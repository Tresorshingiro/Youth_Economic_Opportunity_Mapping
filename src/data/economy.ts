import { LAYERS, SECTORS, type LayerDef, type SectorId } from '../config/sectors';
import type { District } from './youth';

export interface LayerStats {
  key: string;
  status: 'ok' | 'failed';
  byDistrict: Map<string, number>;
}

export interface EconomySummary {
  total: number;
  bySector: { id: SectorId; count: number }[];
  byLayer: { key: string; title: string; sector: SectorId; count: number }[];
  topDistricts: { id: string; name: string; bySector: Record<SectorId, number>; total: number }[];
  coverage: { key: string; title: string; districtsWithData: number; of: number; hasDataInSelected: boolean | null }[];
  failed: string[];
}

const emptySectors = (): Record<SectorId, number> =>
  Object.fromEntries(SECTORS.map((s) => [s.id, 0])) as Record<SectorId, number>;

/**
 * Totals for the active sectors (and visible layers), optionally for one
 * district. A failed layer contributes nothing and is reported in `failed`.
 */
export function aggregate(
  stats: LayerStats[],
  active: Set<SectorId>,
  district: string | null,
  districts: District[],
  hidden: Set<string> = new Set(),
): EconomySummary {
  const defs = new Map<string, LayerDef>(LAYERS.map((l) => [l.key, l]));
  const known = new Set(districts.map((d) => d.id));
  const failed = stats.filter((s) => s.status === 'failed').map((s) => s.key);

  const visible = stats
    .filter((s) => s.status === 'ok')
    .map((s) => ({ s, def: defs.get(s.key) }))
    .filter((x): x is { s: LayerStats; def: LayerDef } => !!x.def && active.has(x.def.sector) && !hidden.has(x.s.key));

  const countIn = (s: LayerStats) =>
    district === null ? [...s.byDistrict.values()].reduce((a, b) => a + b, 0) : (s.byDistrict.get(district) ?? 0);

  const byLayer = visible
    .map(({ s, def }) => ({ key: s.key, title: def.title, sector: def.sector, count: countIn(s) }))
    .sort((a, b) => b.count - a.count);

  const sectorTotals = emptySectors();
  for (const l of byLayer) sectorTotals[l.sector] += l.count;
  const bySector = SECTORS.filter((s) => active.has(s.id))
    .map((s) => ({ id: s.id, count: sectorTotals[s.id] }))
    .sort((a, b) => b.count - a.count);

  const perDistrict = districts.map((d) => {
    const bySector = emptySectors();
    for (const { s, def } of visible) bySector[def.sector] += s.byDistrict.get(d.id) ?? 0;
    return { id: d.id, name: d.name, bySector, total: Object.values(bySector).reduce((a, b) => a + b, 0) };
  });
  const topDistricts = perDistrict.filter((d) => d.total > 0).sort((a, b) => b.total - a.total).slice(0, 10);

  const coverage = visible.map(({ s, def }) => ({
    key: s.key,
    title: def.title,
    districtsWithData: [...s.byDistrict].filter(([id, n]) => n > 0 && known.has(id)).length,
    of: districts.length,
    hasDataInSelected: district === null ? null : (s.byDistrict.get(district) ?? 0) > 0,
  }));

  return {
    total: byLayer.reduce((a, l) => a + l.count, 0),
    bySector,
    byLayer,
    topDistricts,
    coverage,
    failed,
  };
}
