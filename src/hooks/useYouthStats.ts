import { useEffect, useState } from 'react';
import { AuthExpiredError, queryAll } from '../lib/api';
import { SERVICES_ROOT } from '../lib/portal';
import {
  parseEconomy, parseEducation, parseIct, parseLabour, parseNeet, parseNeetGroups, parsePopulation,
  type Economy, type Education, type Ict, type Labour, type Neet, type NeetGroup, type Population,
} from '../data/stats';
import { ACTIVITY_FIELDS, CENTRE_FIELDS, parseActivities, parseCentres, type ActivityRecord, type Centre } from '../data/youthCenters';

/** The Ministry's "YOUTH STATISTICAL" tables behind the MOYA HUB statistics page (one table each). */
const TABLES = {
  population: 'population_characteristics',
  labour: 'labor_force',
  economy: 'economic_activity',
  education: 'education',
  neet: 'neet',
  /** The NEET rate per group of youth (sex, education, subsistence farming), LFS 2025. */
  neetGroups: 'neet_stats_categories',
  ict: 'internet_ict',
} as const;

export type StatsKey = keyof typeof TABLES;

export interface YouthStats {
  population: Population | null;
  labour: Labour | null;
  economy: Economy | null;
  education: Education | null;
  neet: Neet | null;
  neetGroups: NeetGroup[] | null;
  ict: Ict | null;
}

const PARSE: { [K in StatsKey]: (rows: Record<string, unknown>[]) => NonNullable<YouthStats[K]> } = {
  population: parsePopulation,
  labour: parseLabour,
  economy: parseEconomy,
  education: parseEducation,
  neet: parseNeet,
  neetGroups: parseNeetGroups,
  ict: parseIct,
};

const tableUrl = (table: string) => `${SERVICES_ROOT}/Hosted/${table}/FeatureServer/0`;

let statsCache: Promise<{ stats: YouthStats; failed: StatsKey[] }> | null = null;

async function loadStats(): Promise<{ stats: YouthStats; failed: StatsKey[] }> {
  const keys = Object.keys(TABLES) as StatsKey[];
  const results = await Promise.allSettled(keys.map((k) => queryAll(tableUrl(TABLES[k]))));
  if (results.some((r) => r.status === 'rejected' && r.reason instanceof AuthExpiredError)) throw new AuthExpiredError();
  const stats = {} as Record<StatsKey, unknown>;
  const failed: StatsKey[] = [];
  results.forEach((r, i) => {
    const k = keys[i];
    if (r.status === 'fulfilled') stats[k] = PARSE[k](r.value);
    else {
      stats[k] = null;
      failed.push(k);
    }
  });
  return { stats: stats as unknown as YouthStats, failed };
}

const EMPTY: YouthStats = { population: null, labour: null, economy: null, education: null, neet: null, neetGroups: null, ict: null };

/** National youth statistics (seven small tables, read once per session); a table that fails only blanks its own tab. */
export function useYouthStats(): YouthStats & { loading: boolean; failed: StatsKey[] } {
  const [state, setState] = useState<{ stats: YouthStats; failed: StatsKey[] }>({ stats: EMPTY, failed: [] });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    if (!statsCache) {
      statsCache = loadStats();
      statsCache.catch(() => (statsCache = null));
    }
    statsCache
      .then((s) => live && setState(s))
      .catch(() => live && setState({ stats: EMPTY, failed: Object.keys(TABLES) as StatsKey[] }))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);
  return { ...state.stats, failed: state.failed, loading };
}

const CENTRES = `${SERVICES_ROOT}/Hosted/Youth_Centers/FeatureServer`;

export interface CentresData {
  centres: Centre[];
  activities: ActivityRecord[];
}

let centresCache: Promise<CentresData> | null = null;

async function loadCentres(): Promise<CentresData> {
  const [centreRows, activityRows] = await Promise.all([
    queryAll(`${CENTRES}/0`, '1=1', CENTRE_FIELDS),
    queryAll(`${CENTRES}/1`, '1=1', ACTIVITY_FIELDS),
  ]);
  const { centres, alias } = parseCentres(centreRows);
  return { centres, activities: parseActivities(activityRows, alias, centres) };
}

/** Youth centres and their activity reports (about 4,000 rows), read only when the Youth centres tab opens. */
export function useYouthCentres(enabled: boolean): { data: CentresData | null; loading: boolean; failed: boolean } {
  const [data, setData] = useState<CentresData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    if (!centresCache) {
      centresCache = loadCentres();
      centresCache.catch(() => (centresCache = null));
    }
    centresCache.then((d) => live && setData(d)).catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [enabled]);
  return { data, loading: enabled && !data && !failed, failed };
}
