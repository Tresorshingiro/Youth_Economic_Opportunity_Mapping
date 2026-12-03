import { useEffect, useMemo, useState } from 'react';
import { SERVICES, queryAll } from '../lib/api';
import { NISR_FIELDS, parseNisr, type YouthIndicators } from '../data/nisr';

let cache: Promise<Record<string, unknown>[]> | null = null;

/** NISR youth labour rates and education per district (30 rows, one request per session), keyed by district id. */
export function useYouthIndicators(): { indicators: Map<string, YouthIndicators>; loading: boolean; failed: boolean } {
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    if (!cache) {
      cache = queryAll(SERVICES.nisr, '1=1', NISR_FIELDS);
      cache.catch(() => (cache = null));
    }
    cache.then((r) => live && setRows(r)).catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  const indicators = useMemo(() => parseNisr(rows ?? []), [rows]);
  return { indicators, loading: rows === null && !failed, failed };
}
