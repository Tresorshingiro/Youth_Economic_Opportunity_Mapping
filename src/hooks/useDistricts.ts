import { useEffect, useState } from 'react';
import { AuthExpiredError, SERVICES, queryAll } from '../lib/api';
import { YOUTH_FIELDS, parseDistricts, type District } from '../data/youth';

let cache: Promise<District[]> | null = null;

/** The 30 districts with their youth figures; fetched once per session and shared by both pages. */
export function loadDistricts(): Promise<District[]> {
  if (!cache) {
    cache = queryAll(SERVICES.youth, '1=1', YOUTH_FIELDS).then(parseDistricts);
    cache.catch(() => (cache = null));
  }
  return cache;
}

export function useDistricts(): { districts: District[]; loading: boolean; error: string | null } {
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadDistricts()
      .then((d) => live && setDistricts(d))
      .catch((e: unknown) => {
        if (live && !(e instanceof AuthExpiredError)) setError(e instanceof Error ? e.message : 'Could not load youth data');
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);

  return { districts, loading, error };
}
