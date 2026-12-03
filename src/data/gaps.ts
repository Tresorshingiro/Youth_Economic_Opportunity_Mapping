import { LAYERS, type SectorId } from '../config/sectors';
import type { LayerStats } from './economy';

/**
 * Opportunities mapped per district, per 10,000 youth (16–30). Built on the per-district counts the page already
 * loads. Districts are compared with each other only: there is no national benchmark, since mapping is too uneven
 * to support one.
 */
export const PER = 10_000;
/** A category mapped in fewer districts than this was collected in a few places only. */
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
}

/** Each district's sites per 10,000 youth, most first (districts without youth last). */
export function districtRates(counts: Map<string, number>, districts: DistrictLike[]): DistrictRate[] {
  return districts
    .map((d) => {
      const count = counts.get(d.id) ?? 0;
      const rate = d.total > 0 ? (count / d.total) * PER : null;
      return { id: d.id, name: d.name, province: d.province, youth: d.total, count, rate };
    })
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.name.localeCompare(b.name));
}

/** Districts with at least one record of the category. */
export function coverage(stats: LayerStats[], cat: SectorId): number {
  return [...categoryCounts(stats, cat)].filter(([, n]) => n > 0).length;
}

export interface GapCell {
  cat: SectorId;
  count: number;
  /** Sites per 10,000 youth; null without youth. */
  rate: number | null;
  /** The rate as a share of the highest district rate in this category (0–1), for shading; null without a rate. */
  share: number | null;
  /** Place among the districts shown for this category, by rate (1 = most); null without a rate. */
  rank: number | null;
}

export interface GapMatrix {
  cats: SectorId[];
  rows: { id: string; name: string; cells: GapCell[] }[];
  /** Districts with a rate, per category (what `rank` is out of). */
  rated: Partial<Record<SectorId, number>>;
}

/** Every district against every category: its rate per 10,000 youth, and where it stands among the districts shown. */
export function gapMatrix(stats: LayerStats[], districts: DistrictLike[], cats: SectorId[]): GapMatrix {
  const byCat = new Map(cats.map((c) => [c, districtRates(categoryCounts(stats, c), districts)]));
  const rated: GapMatrix['rated'] = {};
  const lookup = new Map<SectorId, Map<string, { rate: number | null; count: number; rank: number | null; max: number }>>();
  for (const c of cats) {
    const rows = byCat.get(c)!.filter((r) => r.rate !== null);
    rated[c] = rows.length;
    const max = Math.max(0, ...rows.map((r) => r.rate!));
    lookup.set(c, new Map(byCat.get(c)!.map((r) => [r.id, { rate: r.rate, count: r.count, rank: r.rate === null ? null : rows.indexOf(r) + 1, max }])));
  }
  const rows = districts.map((d) => ({
    id: d.id,
    name: d.name,
    cells: cats.map((cat) => {
      const e = lookup.get(cat)!.get(d.id)!;
      return { cat, count: e.count, rate: e.rate, rank: e.rank, share: e.rate === null ? null : e.max > 0 ? e.rate / e.max : 0 };
    }),
  }));
  return { cats, rows, rated };
}
