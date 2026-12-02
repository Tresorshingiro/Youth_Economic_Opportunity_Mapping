import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SECTORS, type SectorId } from '../config/sectors';

/** The open category tab from a query string (`?tab=`); anything but a category with data means the Overview. */
export function parseTabParam(search: string): SectorId | null {
  const v = new URLSearchParams(search).get('tab');
  return SECTORS.some((s) => s.id === v) ? (v as SectorId) : null;
}

/** The open category tab, kept in `?tab=` beside `?area=` so a link opens "Agriculture in Nyagatare". */
export function useCategoryTab(): [SectorId | null, (tab: SectorId | null, area?: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const tab = parseTabParam(params.toString());
  const select = useCallback(
    // The area changes in the same step when given (a heatmap cell opens a category for one district).
    (next: SectorId | null, area?: string | null) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (next) p.set('tab', next);
          else p.delete('tab');
          if (area !== undefined) {
            p.delete('district');
            if (area) p.set('area', area);
            else p.delete('area');
          }
          return p;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [tab, select];
}
