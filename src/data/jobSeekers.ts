import { EXTRA_SERVICES, type SectorId } from '../config/sectors';
import { arcgisJson } from '../lib/api';

/**
 * Unemployed job seekers registered per village by MIFOTRA (Hosted/Village_Unemployed_Job_Seekers, layer 9): everyone, and
 * youth (16–30) apart, by sex and by the sectors they seek work in. A job seeker can name several sectors, so the
 * sector figures add up to more than the job seekers. Summed per district by the server.
 */
export const JOB_SEEKERS_LAYER = `${EXTRA_SERVICES.jobSeekers}/9`;

/**
 * The register's sector matched to each opportunity category, by the category's id: the field for all ages; the
 * youth field is the same name with `youth_` in front (cut to 31 characters). Financial services, development
 * partners and on-going projects have no matching sector in the register.
 */
export const SEEKER_SECTORS = {
  mining: 'mining_and_quarrying',
  trade: 'trade__commerce_',
  industry: 'manufacturing__industry_',
  agriculture: 'agriculture_and_livestock',
  tourism: 'accommodation__hospitality_',
  transport: 'transport_of_people_and_goods',
  health: 'health',
  education: 'education',
} as const satisfies Partial<Record<SectorId, string>>;
export type SeekerSector = keyof typeof SEEKER_SECTORS;

/** Each sector as the register names it, in lower case, for titles ("Youth job seekers in trade (commerce)"). */
export const SEEKER_LABELS: Record<SeekerSector, string> = {
  mining: 'mining and quarrying',
  trade: 'trade (commerce)',
  industry: 'manufacturing (industry)',
  agriculture: 'agriculture and livestock',
  tourism: 'accommodation (hospitality)',
  transport: 'transport of people and goods',
  health: 'health',
  education: 'education',
};

/** A short name for table columns ("Youth job seekers (trade)"). */
export const SEEKER_SHORT: Record<SeekerSector, string> = {
  mining: 'mining', trade: 'trade', industry: 'manufacturing', agriculture: 'agriculture',
  tourism: 'hospitality', transport: 'transport', health: 'health', education: 'education',
};

/** The register sector matched to a category, or null when the register has none. */
export const seekerSectorOf = (cat: SectorId): SeekerSector | null => (cat in SEEKER_SECTORS ? (cat as SeekerSector) : null);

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
