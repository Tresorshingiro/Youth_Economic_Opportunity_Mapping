import { classBreaks } from './youth';

/**
 * The Economic map's district shading. Raw counts mostly show where the food basket sites and Kigali's
 * dense layers are, so the default is opportunities per 10,000 young people (16–30) living there.
 */
export type DensityMeasure = 'perYouth' | 'total';
export const PER_YOUTH = 10_000;

export interface DensityDistrict {
  id: string;
  name: string;
  /** Youth (16–30) living in the district. */
  youth: number;
  /** Opportunities mapped there, for the categories and layers shown. */
  count: number;
  /** What is shaded: the count, or the count per 10,000 youth. */
  value: number;
}

export function densityValues(
  counts: Map<string, number>,
  districts: { id: string; name: string; total: number }[],
  measure: DensityMeasure,
): Map<string, DensityDistrict> {
  const m = new Map<string, DensityDistrict>();
  for (const d of districts) {
    const count = counts.get(d.id) ?? 0;
    const youth = d.total || 0;
    const value = measure === 'total' ? count : youth > 0 ? (count / youth) * PER_YOUTH : 0;
    m.set(d.id, { id: d.id, name: d.name, youth, count, value });
  }
  return m;
}

/** A number rounded to two significant digits (12.3 -> 12, 1,234 -> 1,200), so class edges read cleanly. */
export function roundNice(v: number): number {
  if (v <= 0) return 0;
  const step = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / step) * step;
}

/**
 * Class edges between the districts that have something mapped (districts with none get a class of their
 * own): quantiles, rounded, without repeats, strictly inside the range so no class is empty.
 */
export function densityBreaks(values: number[], k = 5): number[] {
  const pos = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (pos.length < 2) return [];
  const min = pos[0];
  const max = pos[pos.length - 1];
  const out: number[] = [];
  for (const b of classBreaks(pos, k).map(roundNice)) {
    if (b > min && b < max && !out.includes(b)) out.push(b);
  }
  return out;
}

export interface DensityClass {
  /** Exclusive lower edge (the first class starts just above 0). */
  min: number;
  /** Inclusive upper edge. */
  max: number;
  label: string;
}

/** Classes over (0, max], each (min, max], labelled for the legend. */
export function densityClasses(breaks: number[], max: number, fmt: (v: number) => string): DensityClass[] {
  if (max <= 0) return [];
  const edges = [0, ...breaks, max];
  return edges.slice(0, -1).map((lo, i) => {
    const hi = edges[i + 1];
    const label = breaks.length === 0 ? `Up to ${fmt(hi)}`
      : i === 0 ? `Under ${fmt(hi)}`
        : i === edges.length - 2 ? `${fmt(lo)} and over`
          : `${fmt(lo)} – ${fmt(hi)}`;
    return { min: lo, max: hi, label };
  });
}

/** One decimal under 10 (per-youth rates are often small), whole numbers above. */
export const fmtDensity = (v: number) =>
  v < 10 ? (Math.round(v * 10) / 10).toLocaleString('en-US') : Math.round(v).toLocaleString('en-US');
