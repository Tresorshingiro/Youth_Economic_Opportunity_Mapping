import { useEffect, useState } from 'react';
import { LAYERS, layerPath, type LayerDef } from '../config/sectors';
import type { LayerStats } from '../data/economy';
import {
  AuthExpiredError,
  countByDistrict,
  countByDistrictName,
  fetchDistrictShapes,
  fetchFoodBasketRows,
  queryAll,
  type FoodBasket,
} from '../lib/api';
import { districtOfPoint, type DistrictShape } from '../lib/pointInPolygon';
import { buildFoodBasket } from '../data/foodBasket';

/** Layer key -> district id -> object ids, for layers placed by location. */
export type PointIds = Map<string, Map<string, number[]>>;

interface ServiceResult {
  stats: LayerStats[];
  pointIds: PointIds;
}

let statsCache: Promise<ServiceResult> | null = null;
let basketCache: Promise<FoodBasket> | null = null;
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

const urlOf = (def: LayerDef) => layerPath(def);

/** Place each record of a coordinates-only layer in the district it falls inside. */
async function countByLocation(def: LayerDef, shapes: Promise<DistrictShape[]>): Promise<{ counts: Map<string, number>; ids: Map<string, number[]> }> {
  const [rows, districts] = await Promise.all([queryAll(urlOf(def), def.baseWhere ?? '1=1', 'objectid,longitude,latitude'), shapes]);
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
export function useLayerStats(): { stats: LayerStats[]; pointIds: PointIds; foodBasket: FoodBasket | null; loading: boolean } {
  const [service, setService] = useState<ServiceResult>({ stats: [], pointIds: new Map() });
  const [basket, setBasket] = useState<{ fb: FoodBasket; stats: LayerStats } | { failed: true } | null>(null);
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
    return () => {
      live = false;
    };
  }, []);

  const foodBasket = basket && 'fb' in basket ? basket.fb : null;
  const extra: LayerStats[] =
    basket === null ? [] : 'fb' in basket ? [basket.stats] : [{ key: 'food-basket', status: 'failed', byDistrict: new Map() }];
  return { stats: [...service.stats, ...extra], pointIds: service.pointIds, foodBasket, loading };
}
