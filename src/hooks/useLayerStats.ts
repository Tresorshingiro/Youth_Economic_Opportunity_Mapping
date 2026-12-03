import { useEffect, useState } from 'react';
import { EXTRA_SERVICES, LAYERS, layerPath, type LayerDef } from '../config/sectors';
import type { LayerStats } from '../data/economy';
import {
  AuthExpiredError,
  countByDistrict,
  countByDistrictName,
  fetchAreaRings,
  fetchDistrictShapes,
  fetchFoodBasketRows,
  fetchPointGeometries,
  fetchSectorCode,
  fetchSectorCodes,
  queryAll,
  type FoodBasket,
} from '../lib/api';
import { districtOfPoint, type DistrictShape } from '../lib/pointInPolygon';
import { buildFoodBasket } from '../data/foodBasket';
import { COOP_FIELDS, buildCoopSet, coopsByDistrict, parseCooperatives, sectorKey, type CoopSet } from '../data/cooperatives';
import { FLAGSHIP_FIELDS, FLAGSHIP_TABLE, flagshipsByDistrict, parseFlagships, placeFlagships, sectorLookupKey, sectorLookups, type FlagshipSet } from '../data/flagships';

/** Layer key -> district id -> object ids, for layers placed by location. */
export type PointIds = Map<string, Map<string, number[]>>;

interface ServiceResult {
  stats: LayerStats[];
  pointIds: PointIds;
}

let statsCache: Promise<ServiceResult> | null = null;
let basketCache: Promise<FoodBasket> | null = null;
let flagshipCache: Promise<FlagshipSet> | null = null;
let coopCache: Promise<CoopSet> | null = null;
let shapesCache: Promise<DistrictShape[]> | null = null;
/** District outlines, fetched once for every layer that is placed by location. */
const shapes = () => {
  if (!shapesCache) {
    shapesCache = fetchDistrictShapes();
    shapesCache.catch(() => (shapesCache = null));
  }
  return shapesCache;
};

/** Food basket sites, read live and turned into points; sites without admin codes are placed by location. */
async function loadFoodBasket(): Promise<FoodBasket> {
  const rows = await fetchFoodBasketRows();
  const needsShapes = rows.some((r) => !String(r.district_id ?? '').trim() && !/^\d{2}/.test(String(r.sector_id ?? '')));
  return buildFoodBasket(rows, needsShapes ? await shapes().catch(() => []) : []);
}

/**
 * Flagship sites: table rows without coordinates. Each is matched to its district (and sector, when named) and
 * shown as that area: a sector from its village outlines, a district from its outline.
 */
async function loadFlagships(): Promise<FlagshipSet> {
  const [rows, districts] = await Promise.all([
    queryAll(`${EXTRA_SERVICES.flagships}/${FLAGSHIP_TABLE}`, '1=1', FLAGSHIP_FIELDS),
    shapes(),
  ]);
  const sites = parseFlagships(rows, new Map(districts.map((d) => [d.id, d.name ?? ''])));
  const found = await Promise.all(sectorLookups(sites).map(async (l) => {
    try {
      const code = await fetchSectorCode(l.districtId, l.sector);
      if (!code) return null;
      const rings = await fetchAreaRings(code);
      return rings.length ? ([sectorLookupKey(l.districtId, l.sector), { code, rings }] as const) : null;
    } catch (e) {
      // A sector that cannot be found or drawn falls back to its district.
      if (e instanceof AuthExpiredError) throw e;
      return null;
    }
  }));
  const sectors = new Map(found.filter((x) => x !== null));
  return placeFlagships(sites, sectors, new Map(districts.map((d) => [d.id, d.rings])));
}

/** Agriculture cooperatives: a few hundred rows, cleaned and placed in the browser (see data/cooperatives.ts). */
async function loadCooperatives(): Promise<CoopSet> {
  const [rows, districts, codes] = await Promise.all([
    queryAll(`${EXTRA_SERVICES.cooperatives}/0`, '1=1', COOP_FIELDS),
    shapes(),
    // Without sector codes the cooperatives still count per district; only the sector filter misses them.
    fetchSectorCodes(sectorKey).catch((e) => {
      if (e instanceof AuthExpiredError) throw e;
      return new Map<string, string>();
    }),
  ]);
  return buildCoopSet(parseCooperatives(rows, districts, codes));
}

const urlOf = (def: LayerDef) => layerPath(def);

/** Place each record of a coordinates-only layer in the district it falls inside. */
async function countByLocation(def: LayerDef, shapes: Promise<DistrictShape[]>): Promise<{ counts: Map<string, number>; ids: Map<string, number[]> }> {
  // Positions from longitude/latitude fields, or from the geometry for layers that keep them nowhere else.
  const read = def.pointsFrom === 'geometry'
    ? fetchPointGeometries(urlOf(def), def.baseWhere ?? '1=1').then((list) => list.map((p) => ({ objectid: p.objectid, longitude: p.lon, latitude: p.lat })))
    : queryAll(urlOf(def), def.baseWhere ?? '1=1', 'objectid,longitude,latitude');
  const [rows, districts] = await Promise.all([read, shapes]);
  const ids = new Map<string, number[]>();
  for (const r of rows) {
    const lon = Number(r.longitude);
    const lat = Number(r.latitude);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    const d = districtOfPoint(lon, lat, districts);
    if (d) ids.set(d, [...(ids.get(d) ?? []), Number(r.objectid)]);
  }
  return { counts: new Map([...ids].map(([d, list]) => [d, list.length])), ids };
}

/** One small statistics query per service layer, in parallel; a failure marks only that layer. */
async function loadServiceStats(): Promise<ServiceResult> {
  const defs = LAYERS.filter((l) => l.source.kind === 'service');
  const pointIds: PointIds = new Map();

  const results = await Promise.allSettled(
    defs.map(async (def) => {
      const join = def.districtJoin ?? 'id';
      if (join === 'name') {
        const names = new Map((await shapes()).map((s) => [s.id, s.name ?? '']));
        return countByDistrictName(urlOf(def), names, def.baseWhere);
      }
      if (join === 'point') {
        const { counts, ids } = await countByLocation(def, shapes());
        pointIds.set(def.key, ids);
        return counts;
      }
      return countByDistrict(urlOf(def), def.baseWhere);
    }),
  );
  if (results.some((r) => r.status === 'rejected' && r.reason instanceof AuthExpiredError)) throw new AuthExpiredError();
  return {
    pointIds,
    stats: results.map((r, i) => ({
      key: defs[i].key,
      status: r.status === 'fulfilled' ? 'ok' : 'failed',
      byDistrict: r.status === 'fulfilled' ? r.value : new Map(),
    })),
  };
}

function basketStats(fb: FoodBasket): LayerStats {
  const m = new Map<string, number>();
  for (const f of fb.features) {
    const id = f.properties.district_id;
    if (id) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return { key: 'food-basket', status: 'ok', byDistrict: m };
}

/**
 * Per-district counts for every layer. The service layer counts and the (much larger)
 * food basket sites (about 13,000 rows) load independently: the page is ready as soon as the
 * counts are in, and the food basket joins when its download finishes.
 */
export function useLayerStats(): {
  stats: LayerStats[]; pointIds: PointIds; foodBasket: FoodBasket | null; flagships: FlagshipSet | null; cooperatives: CoopSet | null; loading: boolean;
} {
  const [service, setService] = useState<ServiceResult>({ stats: [], pointIds: new Map() });
  const [basket, setBasket] = useState<{ fb: FoodBasket; stats: LayerStats } | { failed: true } | null>(null);
  const [flag, setFlag] = useState<FlagshipSet | 'failed' | null>(null);
  const [coop, setCoop] = useState<CoopSet | 'failed' | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    if (!statsCache) {
      statsCache = loadServiceStats();
      statsCache.catch(() => (statsCache = null));
    }
    if (!basketCache) {
      basketCache = loadFoodBasket();
      basketCache.catch(() => (basketCache = null));
    }
    statsCache
      .then((s) => live && setService(s))
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    basketCache
      .then((fb) => live && setBasket({ fb, stats: basketStats(fb) }))
      .catch(() => live && setBasket({ failed: true }));
    if (!flagshipCache) {
      flagshipCache = loadFlagships();
      flagshipCache.catch(() => (flagshipCache = null));
    }
    flagshipCache.then((f) => live && setFlag(f)).catch(() => live && setFlag('failed'));
    if (!coopCache) {
      coopCache = loadCooperatives();
      coopCache.catch(() => (coopCache = null));
    }
    coopCache.then((c) => live && setCoop(c)).catch(() => live && setCoop('failed'));
    return () => {
      live = false;
    };
  }, []);

  const foodBasket = basket && 'fb' in basket ? basket.fb : null;
  const extra: LayerStats[] =
    basket === null ? [] : 'fb' in basket ? [basket.stats] : [{ key: 'food-basket', status: 'failed', byDistrict: new Map() }];
  const flagships = flag && flag !== 'failed' ? flag : null;
  const flagStats: LayerStats[] = flag === null ? [] : [{ key: 'flagships', status: flag === 'failed' ? 'failed' : 'ok', byDistrict: flagships ? flagshipsByDistrict(flagships.sites) : new Map() }];
  const cooperatives = coop && coop !== 'failed' ? coop : null;
  const coopStats: LayerStats[] = coop === null ? [] : [{ key: 'cooperatives', status: coop === 'failed' ? 'failed' : 'ok', byDistrict: cooperatives ? coopsByDistrict(cooperatives.coops) : new Map() }];
  return { stats: [...service.stats, ...extra, ...flagStats, ...coopStats], pointIds: service.pointIds, foodBasket, flagships, cooperatives, loading };
}
