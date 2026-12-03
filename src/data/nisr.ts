/**
 * NISR district table (Hosted/Rwanda_Districts_Population_From_NISR, table 2): youth labour rates for 2025 and
 * education completed, one row per district, keyed by district_code (our two-digit district id).
 *
 * As published (Dec 2026) the table's values from population_2022 to the education shares sit one column to
 * the left of their heading: population_2022 holds the share of national population, the participation field
 * holds the NEET rate (equal to the LFS table's), and so on; the real population count is lost and the
 * university share is empty. The shift is detected per row (a population "count" under 1,000 is a share), so the
 * fields are read right whether or not the table is fixed. The persons_* counts are not shifted: the education
 * shares are worked out from them.
 */

/** The table's fields in their published order: when shifted, each holds the value of the next. */
const ORDER = [
  'population_2022', 'share_of_national_population_20', 'youth_unemployment_rate_2025__', 'youth_employment_to_population_',
  'youth_labour_force_participatio', 'youth_not_in_employment_educati', 'share_no_education_completed_20',
] as const;

/** Education levels, lowest first, with the field counting the people who completed each. */
export const EDUCATION_LEVELS = [
  { key: 'none', label: 'No education', field: 'persons_no_education_completed_' },
  { key: 'primary', label: 'Primary', field: 'persons_primary_completed_2025' },
  { key: 'lower', label: 'Lower secondary', field: 'persons_lower_secondary_complet' },
  { key: 'upper', label: 'Upper secondary', field: 'persons_upper_secondary_complet' },
  { key: 'university', label: 'University', field: 'persons_university_completed_20' },
] as const;

export type EducationKey = (typeof EDUCATION_LEVELS)[number]['key'];

export const NISR_FIELDS = ['district', 'district_code', ...ORDER, ...EDUCATION_LEVELS.map((l) => l.field)].join(',');

export interface YouthIndicators {
  /** Share of Rwanda's population (%). */
  populationShare: number | null;
  /** Youth unemployment, employment-to-population, labour force participation and NEET rates, 2025 (%). */
  unemployment: number | null;
  employment: number | null;
  participation: number | null;
  neet: number | null;
  /** People by highest level completed, and their total. */
  education: Record<EducationKey, number> & { total: number };
}

const num = (v: unknown) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Whether a row's values sit one column left of their headings (see above). */
export const isShifted = (r: Record<string, unknown>) => {
  const pop = num(r.population_2022);
  return pop !== null && pop < 1000;
};

export function parseNisr(rows: Record<string, unknown>[]): Map<string, YouthIndicators> {
  const out = new Map<string, YouthIndicators>();
  for (const r of rows) {
    const id = String(r.district_code ?? '').trim();
    if (!/^\d{2}$/.test(id)) continue;
    // A field's value: in a shifted row, it sits under the field before it.
    const shift = isShifted(r);
    const get = (field: (typeof ORDER)[number]) => num(shift ? r[ORDER[ORDER.indexOf(field) - 1]] : r[field]);
    const counts = Object.fromEntries(EDUCATION_LEVELS.map((l) => [l.key, Math.max(0, num(r[l.field]) ?? 0)])) as Record<EducationKey, number>;
    out.set(id, {
      populationShare: get('share_of_national_population_20'),
      unemployment: get('youth_unemployment_rate_2025__'),
      employment: get('youth_employment_to_population_'),
      participation: get('youth_labour_force_participatio'),
      neet: get('youth_not_in_employment_educati'),
      education: { ...counts, total: EDUCATION_LEVELS.reduce((a, l) => a + counts[l.key], 0) },
    });
  }
  return out;
}
