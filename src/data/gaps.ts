import { LAYERS, type SectorId } from '../config/sectors';
import type { LayerStats } from './economy';

/**
 * Where youth opportunities are, or are lacking, per district: sites per 10,000 youth (16–30), compared
 * with the rate for Rwanda as a whole. Built on the per-district counts the page already loads.
 */
export const PER = 10_000;
/** Under half the national rate is "lacking". */
export const LACKING = 0.5;
/** A category mapped in fewer districts than this is too patchy to call a gap anywhere. */
export const MIN_COVERAGE = 10;

/** Layers counted for a category (or every category): Bralirwa selling points never are. */
function layersOf(cat: SectorId | 'all', hidden?: Set<string>) {
  return new Set(LAYERS.filter((l) => !l.defaultHidden && (cat === 'all' || l.sector === cat) && !hidden?.has(l.key)).map((l) => l.key));
}

/** Sites per district for one category: its layers that loaded, without Bralirwa or layers switched off. */
export function categoryCounts(stats: LayerStats[], cat: SectorId | 'all', hidden?: Set<string>): Map<string, number> {
  const keys = layersOf(cat, hidden);
  const out = new Map<string, number>();
  for (const s of stats) {
    if (s.status !== 'ok' || !keys.has(s.key)) continue;
    for (const [id, n] of s.byDistrict) out.set(id, (out.get(id) ?? 0) + n);
  }
  return out;
}

interface DistrictLike {
  id: string;
  name: string;
  province: string;
  total: number;
}

export interface DistrictRate {
  id: string;
  name: string;
  province: string;
  youth: number;
  count: number;
  /** Sites per 10,000 youth; null without youth. */
  rate: number | null;
  /** Rate divided by the national rate; null when either is unknown. */
  ratio: number | null;
}

/** Sites per 10,000 youth over all the districts given (those with youth). */
export function nationalRate(counts: Map<string, number>, districts: DistrictLike[]): number | null {
  const youth = districts.reduce((a, d) => a + (d.total > 0 ? d.total : 0), 0);
  if (youth <= 0) return null;
  const sites = districts.reduce((a, d) => a + (d.total > 0 ? counts.get(d.id) ?? 0 : 0), 0);
  return (sites / youth) * PER;
}

/** Each district's rate and ratio to Rwanda, best served first (districts without youth last). */
export function districtRates(counts: Map<string, number>, districts: DistrictLike[], national: number | null): DistrictRate[] {
  return districts
    .map((d) => {
      const count = counts.get(d.id) ?? 0;
      const rate = d.total > 0 ? (count / d.total) * PER : null;
      const ratio = rate !== null && national ? rate / national : null;
      return { id: d.id, name: d.name, province: d.province, youth: d.total, count, rate, ratio };
    })
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.name.localeCompare(b.name));
}

/** Sites a district would need to reach the national rate (0 when it already does). */
export function sitesToNational(r: DistrictRate, national: number | null): number {
  if (!national || r.youth <= 0) return 0;
  return Math.max(0, Math.ceil((national * r.youth) / PER - r.count - 1e-9));
}

/** Districts with at least one record of the category. */
export function coverage(stats: LayerStats[], cat: SectorId): number {
  return [...categoryCounts(stats, cat)].filter(([, n]) => n > 0).length;
}

export interface GapCell {
  cat: SectorId;
  count: number;
  rate: number | null;
  ratio: number | null;
}

export interface GapMatrix {
  cats: SectorId[];
  rows: { id: string; name: string; cells: GapCell[] }[];
  national: Partial<Record<SectorId, number | null>>;
}

/** Every district against every category, each as a ratio to that category's national rate. */
export function gapMatrix(stats: LayerStats[], districts: DistrictLike[], cats: SectorId[], nationalDistricts: DistrictLike[] = districts): GapMatrix {
  const counts = new Map(cats.map((c) => [c, categoryCounts(stats, c)]));
  const national = Object.fromEntries(cats.map((c) => [c, nationalRate(counts.get(c)!, nationalDistricts)])) as GapMatrix['national'];
  const rows = districts.map((d) => ({
    id: d.id,
    name: d.name,
    cells: cats.map((cat) => {
      const count = counts.get(cat)!.get(d.id) ?? 0;
      const rate = d.total > 0 ? (count / d.total) * PER : null;
      const nat = national[cat];
      return { cat, count, rate, ratio: rate !== null && nat ? rate / nat : null };
    }),
  }));
  return { cats, rows, national };
}

/**
 * Districts under half the national rate in at least one category, most gaps first. Categories mapped in
 * fewer than `minCoverage` districts are left out: their gaps are gaps in the data.
 */
export function mostLacking(matrix: GapMatrix, stats: LayerStats[], minCoverage = MIN_COVERAGE): { id: string; name: string; lacking: SectorId[] }[] {
  const counted = new Set(matrix.cats.filter((c) => coverage(stats, c) >= minCoverage));
  return matrix.rows
    .map((r) => ({ id: r.id, name: r.name, lacking: r.cells.filter((c) => counted.has(c.cat) && c.ratio !== null && c.ratio < LACKING).map((c) => c.cat) }))
    .filter((r) => r.lacking.length > 0)
    .sort((a, b) => b.lacking.length - a.lacking.length || a.name.localeCompare(b.name));
}
