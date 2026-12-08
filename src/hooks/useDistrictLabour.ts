import { useEffect, useMemo, useState } from 'react';
import { SERVICES, queryAll } from '../lib/api';
import { LABOUR_FIELDS, NEET_FIELDS, labourByDistrict, type DistrictLabour } from '../data/labour';

type Rows = Record<string, unknown>[];
let cache: Promise<[PromiseSettledResult<Rows>, PromiseSettledResult<Rows>]> | null = null;

/**
 * District labour indicators, with the NEET rate from the NEET table (neet_district_2025), keyed by district id:
 * two small tables, read once per session. Either can fail without taking the other down.
 */
export function useDistrictLabour(districts: { id: string; name: string }[]): {
  labour: Map<string, DistrictLabour>;
  loading: boolean;
  /** The labour table failed (unemployment, participation, earnings). */
  failed: boolean;
  /** Neither table gave NEET rates. */
  neetFailed: boolean;
} {
  const [state, setState] = useState<{ labour: Rows | null; neet: Rows | null; done: boolean }>({ labour: null, neet: null, done: false });
  useEffect(() => {
    let live = true;
    if (!cache) {
      cache = Promise.allSettled([queryAll(SERVICES.districtLabour, '1=1', LABOUR_FIELDS), queryAll(SERVICES.districtNeet, '1=1', NEET_FIELDS)]);
      // A failed table is tried again on the next visit.
      cache.then((r) => r.some((x) => x.status === 'rejected') && (cache = null));
    }
    cache.then(([l, n]) => live && setState({
      labour: l.status === 'fulfilled' ? l.value : null,
      neet: n.status === 'fulfilled' ? n.value : null,
      done: true,
    }));
    return () => {
      live = false;
    };
  }, []);
  const labour = useMemo(() => labourByDistrict(state.labour ?? [], districts, state.neet ?? []), [state, districts]);
  return {
    labour,
    loading: !state.done,
    failed: state.done && !state.labour,
    neetFailed: state.done && !state.labour && !state.neet,
  };
}
