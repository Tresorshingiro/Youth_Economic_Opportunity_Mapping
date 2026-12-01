import { useEffect, useState } from 'react';
import { AuthExpiredError, queryAll } from '../lib/api';
import {
  parseEconomy,
  parseEducation,
  parseIct,
  parseLabour,
  parseNeet,
  parsePopulation,
  type Economy,
  type Education,
  type Ict,
  type Labour,
  type Neet,
  type Population,
} from '../data/stats';

/** The Ministry's "YOUTH STATISTICAL" tables on GeoHub (one layer each). */
const TABLES = {
  population: 'population_characteristics',
  labour: 'labor_force',
  economy: 'economic_activity',
  education: 'education',
  neet: 'neet',
  ict: 'internet_ict',
} as const;

type Key = keyof typeof TABLES;

export interface YouthStats {
  population: Population | null;
  labour: Labour | null;
  economy: Economy | null;
  education: Education | null;
  neet: Neet | null;
  ict: Ict | null;
}

const PARSE: { [K in Key]: (rows: Record<string, unknown>[]) => NonNullable<YouthStats[K]> } = {
  population: parsePopulation,
  labour: parseLabour,
  economy: parseEconomy,
  education: parseEducation,
  neet: parseNeet,
  ict: parseIct,
};

const url = (table: string) => `/api/portal/srv/rest/services/Hosted/${table}/FeatureServer/0`;

let cache: Promise<{ stats: YouthStats; failed: Key[] }> | null = null;

async function load(): Promise<{ stats: YouthStats; failed: Key[] }> {
  const keys = Object.keys(TABLES) as Key[];
  const results = await Promise.allSettled(keys.map((k) => queryAll(url(TABLES[k]))));
  if (results.some((r) => r.status === 'rejected' && r.reason instanceof AuthExpiredError)) throw new AuthExpiredError();
  const stats = {} as Record<Key, unknown>;
  const failed: Key[] = [];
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

const EMPTY: YouthStats = { population: null, labour: null, economy: null, education: null, neet: null, ict: null };

/** National youth indicators; each table loads on its own so one failure only blanks its cards. */
export function useYouthStats(): YouthStats & { loading: boolean; failed: Key[] } {
  const [state, setState] = useState<{ stats: YouthStats; failed: Key[] }>({ stats: EMPTY, failed: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    if (!cache) {
      cache = load();
      cache.catch(() => (cache = null));
    }
    cache
      .then((s) => live && setState(s))
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);

  return { ...state.stats, failed: state.failed, loading };
}
