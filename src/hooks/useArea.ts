import { useCallback, useEffect, useMemo, useState } from 'react';
import { coopsInArea, type CoopSet } from '../data/cooperatives';
import { useSearchParams } from 'react-router-dom';
import { LAYERS, layerPath, layerWhere, needsSpatial, type WhereContext } from '../config/sectors';
import { isAreaCode, unitsFromVillages, type Area, type DistrictUnits } from '../data/area';
import { AuthExpiredError, countWhere, fetchAreaRings, fetchDistrictVillages, idsInArea, type FoodBasket } from '../lib/api';
import { flagshipsInArea, type FlagshipSet } from '../data/flagships';

/** The picked area from a query string (`?area=`, or the older `?district=`); only a valid code is accepted. */
export function parseAreaParam(search: string): string | null {
  const p = new URLSearchParams(search);
  const v = p.get('area') ?? p.get('district');
  return isAreaCode(v) ? v : null;
}

/** Picked area (province, district, sector, cell or village code), kept in `?area=` so it survives reloads. */
export function useAreaSelection(): [string | null, (code: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const code = parseAreaParam(params.toString());
  const select = useCallback(
    (next: string | null) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          p.delete('district');
          if (isAreaCode(next)) p.set('area', next);
          else p.delete('area');
          return p;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [code, select];
}

const unitsCache = new Map<string, Promise<DistrictUnits>>();

/** A district's sectors, cells and villages (one request per district, kept for the session). */
export function useDistrictUnits(district: string | null): { units: DistrictUnits | null; failed: boolean } {
  const [state, setState] = useState<{ district: string; units: DistrictUnits | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!district) return;
    let live = true;
    let p = unitsCache.get(district);
    if (!p) {
      p = fetchDistrictVillages(district).then(unitsFromVillages);
      unitsCache.set(district, p);
      p.catch(() => unitsCache.delete(district));
    }
    p.then((units) => live && setState({ district, units, failed: false }))
      .catch(() => live && setState({ district, units: null, failed: true }));
    return () => {
      live = false;
    };
  }, [district]);
  if (!district || state?.district !== district) return { units: null, failed: false };
  return { units: state.units, failed: state.failed };
}

export interface AreaData {
  /** The village outlines of a sector, cell or village (null for provinces and districts, drawn from the district layer). */
  rings: number[][][] | null;
  /** Records per layer inside the area (null: use the per-district counts). */
  counts: Map<string, number> | null;
  /** Object ids inside the area, for layers filtered by location there. */
  spatialIds: Map<string, number[]>;
  loading: boolean;
}

const EMPTY: AreaData = { rings: null, counts: null, spatialIds: new Map(), loading: false };

/** Food basket sites inside an area (by their village code, or their district for a district or province). */
export function basketInArea(fb: FoodBasket | null, area: Area | null) {
  if (!fb) return [];
  if (!area) return fb.features;
  if (area.level === 'province' || area.level === 'district') {
    return fb.features.filter((f) => area.districtIds.includes(f.properties.district_id));
  }
  return fb.features.filter((f) => f.properties.village_id?.startsWith(area.code));
}

/**
 * Outline, per-layer counts and location filters for an area below district level. Province and district
 * counts come from the per-district statistics already loaded, so they need nothing here.
 */
export function useAreaData(
  area: Area | null, ctx: WhereContext, foodBasket: FoodBasket | null, flagships: FlagshipSet | null = null, cooperatives: CoopSet | null = null,
): AreaData {
  const [data, setData] = useState<AreaData & { code: string | null }>({ ...EMPTY, code: null });
  const code = area && area.level !== 'province' && area.level !== 'district' ? area.code : null;
  // Cooperatives in the area, worked out in the browser (by sector code, or by position inside a cell or village).
  const ready = !!code && data.code === code && !data.loading;
  const coopsHere = useMemo(
    () => (ready && cooperatives ? coopsInArea(cooperatives.coops, area, data.rings) : null),
    [ready, cooperatives, area, data.rings],
  );
  const spatialIds = useMemo(() => {
    if (!coopsHere || !area || (area.level !== 'cell' && area.level !== 'village')) return data.spatialIds;
    return new Map(data.spatialIds).set('cooperatives', coopsHere.map((c) => c.id));
  }, [coopsHere, area, data.spatialIds]);

  useEffect(() => {
    if (!code || !area) {
      setData({ ...EMPTY, code: null });
      return;
    }
    let live = true;
    setData({ ...EMPTY, loading: true, code });
    (async () => {
      const rings = await fetchAreaRings(code);
      const services = LAYERS.filter((d) => d.source.kind === 'service');
      const spatial = services.filter((d) => needsSpatial(d, area.level));
      const idLists = await Promise.all(spatial.map((d) => idsInArea(layerPath(d), rings, d.baseWhere).catch(() => [] as number[])));
      const spatialIds = new Map(spatial.map((d, i) => [d.key, idLists[i]]));
      const full = { ...ctx, spatialIds };
      const counts = new Map<string, number>();
      await Promise.all(services.map(async (d) => {
        if (spatialIds.has(d.key)) counts.set(d.key, spatialIds.get(d.key)!.length);
        else counts.set(d.key, await countWhere(layerPath(d), layerWhere(d, area, full)).catch((e) => {
          if (e instanceof AuthExpiredError) throw e;
          return 0;
        }));
      }));
      if (live) setData({ rings, counts, spatialIds, loading: false, code });
    })().catch(() => live && setData({ ...EMPTY, code }));
    return () => {
      live = false;
    };
    // The area's code says everything about it; ctx only changes when the district names arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, ctx.names, ctx.pointIds]);

  if (!code || data.code !== code) return code ? { ...EMPTY, loading: true } : EMPTY;
  const counts = data.counts
    ? new Map(data.counts).set('food-basket', basketInArea(foodBasket, area).length).set('flagships', flagshipsInArea(flagships?.sites ?? [], area).length)
    : null;
  if (counts && coopsHere) counts.set('cooperatives', coopsHere.length);
  return { ...data, counts, spatialIds };
}
