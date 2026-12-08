/**
 * District labour force indicators (Labour Force Survey 2025, one row per district). Only the NEET rate is
 * for youth; unemployment and participation cover everyone of working age (16+).
 */
export interface DistrictLabour {
  year: number | null;
  /** Youth not in employment, education or training (%). */
  neet: number | null;
  /** LU1 unemployment rate, 16+ (%). */
  unemployment: number | null;
  /** Labour force participation rate, 16+ (%). */
  participation: number | null;
  /** Median monthly earnings at the main job (RWF). */
  earnings: number | null;
}

export const LABOUR_FIELDS = [
  'district', 'year', 'neet_rate_youth__not_in_employm', 'lu1_unemployment_rate____',
  'labour_force_participation_rate', 'median_monthly_earnings_at_main',
].join(',');

const num = (v: unknown) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Names compared without case, spaces or the "District" suffix some tables add. */
const key = (name: unknown) => String(name ?? '').toUpperCase().replace(/\s+DISTRICT$/, '').replace(/\s+/g, '');

/** The NEET table's fields (neet_district_2025: one row per district, the youth NEET rate of LFS 2025). */
export const NEET_FIELDS = 'province,district,neet_rate2025';

/**
 * Rows of the table, keyed by our district id (the table names districts, it has no codes). The NEET rate comes
 * from the NEET table (
eetRows) where it has the district, else from the labour table.
 */
export function labourByDistrict(
  rows: Record<string, unknown>[],
  districts: { id: string; name: string }[],
  neetRows: Record<string, unknown>[] = [],
): Map<string, DistrictLabour> {
  const ids = new Map(districts.map((d) => [key(d.name), d.id]));
  const out = new Map<string, DistrictLabour>();
  for (const r of rows) {
    const id = ids.get(key(r.district));
    if (!id) continue;
    out.set(id, {
      year: num(r.year),
      neet: num(r.neet_rate_youth__not_in_employm),
      unemployment: num(r.lu1_unemployment_rate____),
      participation: num(r.labour_force_participation_rate),
      earnings: num(r.median_monthly_earnings_at_main),
    });
  }
  for (const r of neetRows) {
    const id = ids.get(key(r.district));
    const neet = num(r.neet_rate2025);
    if (!id || neet === null) continue;
    const cur = out.get(id) ?? { year: 2025, neet: null, unemployment: null, participation: null, earnings: null };
    out.set(id, { ...cur, neet });
  }
  return out;
}

/** Rank of a district by NEET rate (1 = highest), among the districts given. */
export function neetRank(id: string, labour: Map<string, DistrictLabour>, ids: string[]): number | null {
  const own = labour.get(id)?.neet;
  if (own === null || own === undefined) return null;
  return ids.filter((d) => (labour.get(d)?.neet ?? -1) > own).length + 1;
}
