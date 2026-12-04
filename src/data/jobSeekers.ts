import { EXTRA_SERVICES } from '../config/sectors';
import { arcgisJson } from '../lib/api';

/**
 * Unemployed job seekers registered per village by MIFOTRA (Hosted/Village_Unemployed_Job_Seekers, layer 9): everyone, and
 * youth (16–30) apart, by sex and by the sectors they seek work in. A job seeker can name several sectors, so the
 * sector figures add up to more than the job seekers. Summed per district by the server.
 */
export const JOB_SEEKERS_LAYER = `${EXTRA_SERVICES.jobSeekers}/9`;

/** The sector fields of the layer, all ages; the youth table's field is the same name with `youth_` in front (cut to 31 characters). */
export const SEEKER_SECTORS = {
  mining: 'mining_and_quarrying',
  trade: 'trade__commerce_',
  industry: 'manufacturing__industry_',
  agriculture: 'agriculture_and_livestock',
} as const;
export type SeekerSector = keyof typeof SEEKER_SECTORS;

const youthField = (f: string) => `youth_${f}`.slice(0, 31);

export interface DistrictSeekers {
  /** All job seekers (women + men) and youth job seekers. */
  all: number;
  youth: number;
  youthFemale: number;
  /** Job seekers naming each sector: all ages, and youth. */
  sector: Record<SeekerSector, { all: number; youth: number }>;
}

interface StatsResponse { features?: { attributes: Record<string, unknown> }[] }

/** Builds the per-district figures from the grouped sums (exported for tests). */
export function parseSeekers(features: { attributes: Record<string, unknown> }[]): Map<string, DistrictSeekers> {
  const n = (v: unknown) => Number(v) || 0;
  const out = new Map<string, DistrictSeekers>();
  for (const { attributes: a } of features) {
    const id = String(a.district_id ?? '').trim();
    if (!/^\d{2}$/.test(id)) continue;
    const sector = Object.fromEntries(Object.entries(SEEKER_SECTORS).map(([k, f]) => [k, { all: n(a[f]), youth: n(a[youthField(f)]) }])) as DistrictSeekers['sector'];
    const prev = out.get(id);
    const row: DistrictSeekers = { all: n(a.female) + n(a.male), youth: n(a.youth_f16_30), youthFemale: n(a.youth_female), sector };
    if (prev) {
      // The same district id under two spellings of its name: add them up.
      prev.all += row.all;
      prev.youth += row.youth;
      prev.youthFemale += row.youthFemale;
      for (const k of Object.keys(sector) as SeekerSector[]) {
        prev.sector[k].all += sector[k].all;
        prev.sector[k].youth += sector[k].youth;
      }
    } else out.set(id, row);
  }
  return out;
}

let cache: Promise<Map<string, DistrictSeekers>> | null = null;

/** Job seekers per district id, read once per session. */
export function fetchJobSeekers(): Promise<Map<string, DistrictSeekers>> {
  if (cache) return cache;
  const fields = ['female', 'male', 'youth_f16_30', 'youth_female', ...Object.values(SEEKER_SECTORS).flatMap((f) => [f, youthField(f)])];
  cache = arcgisJson<StatsResponse>(`${JOB_SEEKERS_LAYER}/query`, {
    where: '1=1',
    groupByFieldsForStatistics: 'district_id',
    outStatistics: JSON.stringify(fields.map((f) => ({ statisticType: 'sum', onStatisticField: f, outStatisticFieldName: f }))),
  }).then((r) => parseSeekers(r.features ?? []));
  cache.catch(() => { cache = null; });
  return cache;
}
