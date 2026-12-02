import { useEffect, useMemo, useState } from 'react';
import { SERVICES, queryAll } from '../lib/api';
import { LABOUR_FIELDS, labourByDistrict, type DistrictLabour } from '../data/labour';

let cache: Promise<Record<string, unknown>[]> | null = null;

/** District labour indicators (30 rows, one request per session), keyed by district id. */
export function useDistrictLabour(districts: { id: string; name: string }[]): { labour: Map<string, DistrictLabour>; loading: boolean; failed: boolean } {
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    if (!cache) {
      cache = queryAll(SERVICES.districtLabour, '1=1', LABOUR_FIELDS);
      cache.catch(() => (cache = null));
    }
    cache.then((r) => live && setRows(r)).catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  const labour = useMemo(() => labourByDistrict(rows ?? [], districts), [rows, districts]);
  return { labour, loading: rows === null && !failed, failed };
}
