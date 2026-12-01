import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/** The selected district from a query string; only a two-digit id is accepted. */
export function parseDistrictParam(search: string): string | null {
  const v = new URLSearchParams(search).get('district');
  return v && /^\d{2}$/.test(v) ? v : null;
}

/** Selected district, kept in `?district=` so it survives tab switches and reloads. */
export function useDistrictSelection(): [string | null, (id: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const selected = parseDistrictParam(params.toString());
  const select = useCallback(
    (id: string | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (id && /^\d{2}$/.test(id)) next.set('district', id);
          else next.delete('district');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [selected, select];
}
