/** Youth (16–30) population per district, from youth_district_population. */
export interface District {
  id: string;
  name: string;
  province: string;
  total: number;
  age: { a16_20: number; a21_25: number; a26_30: number };
  male: number;
  female: number;
  /** [16–20, 21–25, 26–30] */
  sexByAge: { male: [number, number, number]; female: [number, number, number] };
  /** Youth as a share of the district's population, in percent. */
  youthPct: number;
  /**
   * NEET youth by sex, from the layer's female_neet_pop / male_neet_pop (null when missing). Interim figures: the
   * data team derived them from the district NEET rate applied to each sex's population, not from survey rates by sex.
   */
  neet?: { rate: number | null; female: number; male: number } | null;
}

export const AGE_GROUPS = ['16–20', '21–25', '26–30'] as const;

/** Fields to request from the youth layer. */
export const YOUTH_FIELDS = [
  'district_id', 'district', 'province', 'total_youth_number', 'f16_20_pop', 'f21_25_pop', 'f26_30_pop',
  'male_16_20', 'female_16_20', 'male_21_25', 'female_21_25', 'male_26_30', 'female_26_30', 'male', 'female', 'youth_percentage',
  'neet', 'female_neet_pop', 'male_neet_pop',
].join(',');

/** The largest value the layer's NEET count fields (small integers) can hold: a count at it was cut off. */
export const SMALLINT_MAX = 32_767;

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};

/**
 * A NEET count from the layer. One cut off at the field's limit is worked out again the way the layer
 * computes it (the sex's youth population times the district NEET rate).
 */
export function neetCount(raw: unknown, population: number, rate: number | null): number | null {
  const v = num(raw);
  if (v === null) return null;
  if (v >= SMALLINT_MAX && rate !== null && population > 0) return Math.round((population * rate) / 100);
  return v;
}

const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

export function parseDistricts(rows: Record<string, unknown>[]): District[] {
  return rows.map((r) => ({
    id: String(r.district_id ?? ''),
    name: String(r.district ?? ''),
    // The source data spells one province "Estern Province".
    province: String(r.province ?? '').replace(/^Estern\b/, 'Eastern'),
    total: n(r.total_youth_number),
    age: { a16_20: n(r.f16_20_pop), a21_25: n(r.f21_25_pop), a26_30: n(r.f26_30_pop) },
    male: n(r.male),
    female: n(r.female),
    sexByAge: {
      male: [n(r.male_16_20), n(r.male_21_25), n(r.male_26_30)],
      female: [n(r.female_16_20), n(r.female_21_25), n(r.female_26_30)],
    },
    youthPct: n(r.youth_percentage),
    neet: (() => {
      const rate = num(r.neet);
      const female = neetCount(r.female_neet_pop, n(r.female), rate);
      const male = neetCount(r.male_neet_pop, n(r.male), rate);
      return female === null || male === null ? null : { rate, female, male };
    })(),
  }));
}

export interface YouthSummary {
  total: number;
  female: number;
  male: number;
  largest: District;
  byProvince: { name: string; total: number }[];
  byAge: [number, number, number];
  sexByAge: { male: [number, number, number]; female: [number, number, number] };
}

const add3 = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Totals for the selected district, or the whole country when nothing (or an unknown id) is selected. */
export function summarize(districts: District[], selectedId: string | null): YouthSummary {
  const picked = districts.find((d) => d.id === selectedId);
  const scope = picked ? [picked] : districts;

  const provinces = new Map<string, number>();
  for (const d of districts) provinces.set(d.province, (provinces.get(d.province) ?? 0) + d.total);

  let byAge: [number, number, number] = [0, 0, 0];
  let male: [number, number, number] = [0, 0, 0];
  let female: [number, number, number] = [0, 0, 0];
  for (const d of scope) {
    byAge = add3(byAge, [d.age.a16_20, d.age.a21_25, d.age.a26_30]);
    male = add3(male, d.sexByAge.male);
    female = add3(female, d.sexByAge.female);
  }

  return {
    total: scope.reduce((s, d) => s + d.total, 0),
    female: scope.reduce((s, d) => s + d.female, 0),
    male: scope.reduce((s, d) => s + d.male, 0),
    largest: districts.reduce((a, b) => (b.total > a.total ? b : a), districts[0]),
    byProvince: [...provinces].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
    byAge,
    sexByAge: { male, female },
  };
}

/**
 * The province filter to use once a district is selected: if the district lies
 * outside the chosen province, widen to all provinces, so labels and numbers agree.
 */
export function provinceForSelection(province: string, selectedId: string | null, districts: District[]): string {
  if (province === 'all' || !selectedId) return province;
  const d = districts.find((x) => x.id === selectedId);
  return d && d.province !== province ? 'all' : province;
}

/** Quantile class breaks: k-1 inner thresholds, ascending. */
export function classBreaks(values: number[], k = 5): number[] {
  if (!values.length) return [];
  const sorted = [...values].sort((a, b) => a - b);
  return Array.from({ length: k - 1 }, (_, i) => {
    const pos = ((i + 1) / k) * (sorted.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  });
}

export type AgeFilter = 'all' | 0 | 1 | 2; // index into AGE_GROUPS
export type SexFilter = 'all' | 'female' | 'male';

/** Youth in a district for one age group and/or sex (all ages and both sexes by default). */
export function groupCount(d: District, age: AgeFilter = 'all', sex: SexFilter = 'all'): number {
  if (age === 'all') return sex === 'all' ? d.total : d[sex];
  if (sex === 'all') return d.sexByAge.male[age] + d.sexByAge.female[age];
  return d.sexByAge[sex][age];
}

/** One age/sex group per province, largest first. */
export function provinceGroups(districts: District[], age: AgeFilter = 'all', sex: SexFilter = 'all'): { name: string; total: number }[] {
  const m = new Map<string, number>();
  for (const d of districts) m.set(d.province, (m.get(d.province) ?? 0) + groupCount(d, age, sex));
  return [...m].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
}

/** A district's youth per age group [16–20, 21–25, 26–30], for one sex or both. */
export function ageCounts(d: District, sex: SexFilter = 'all'): [number, number, number] {
  if (sex !== 'all') return d.sexByAge[sex];
  return [d.age.a16_20, d.age.a21_25, d.age.a26_30];
}

/** "young women", "young men" or "youth": the centre caption of a chart for that group. */
export const sexNoun = (sex: SexFilter) => (sex === 'female' ? 'young women' : sex === 'male' ? 'young men' : 'youth');

/** "Young women 21–25", "Youth (16–30)", … for titles and the hover card. */
export function groupLabel(age: AgeFilter, sex: SexFilter): string {
  const who = sex === 'female' ? 'Young women' : sex === 'male' ? 'Young men' : 'Youth';
  return `${who} (${age === 'all' ? '16–30' : AGE_GROUPS[age]})`;
}

/** 1, 2, 2.5 and 5 times a power of ten: steps that make readable class edges. */
function niceSteps(rough: number): number[] {
  const p = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 2.5, 5, 10, 20].map((m) => m * p);
}

/**
 * Equal-interval classes: every colour covers the same range of values, on rounded edges
 * (e.g. 0 · 20k · 40k · 60k), at most `k` classes. Returns the edges, lowest first.
 */
export function equalIntervals(values: number[], k = 5): number[] {
  const finite = values.filter((v) => Number.isFinite(v));
  if (!finite.length) return [0, 1];
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  if (max === min) return [min, max + 1];
  for (const step of niceSteps((max - min) / k)) {
    const lo = Math.floor(min / step) * step;
    const n = Math.max(1, Math.ceil((max - lo) / step));
    if (n <= k) {
      // Rounded to the step's precision, so 0.1 + 0.2 does not show as 0.30000000000000004.
      const digits = Math.max(0, -Math.floor(Math.log10(step)) + 1);
      return Array.from({ length: n + 1 }, (_, i) => Number((lo + i * step).toFixed(digits)));
    }
  }
  return [min, max];
}

/** `n` colours spread over a ramp from light to dark (all of it when n equals its length). */
export function spreadRamp<T>(ramp: readonly T[], n: number): T[] {
  if (n >= ramp.length) return [...ramp];
  if (n <= 1) return [ramp[ramp.length - 1]];
  return Array.from({ length: n }, (_, i) => ramp[Math.round((i * (ramp.length - 1)) / (n - 1))]);
}

/** Class index 0..breaks.length for a value. */
export function classify(value: number, breaks: number[]): number {
  return breaks.filter((b) => value > b).length;
}
