import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

export const YOUTH_TABS = ['population', 'economy', 'education', 'ict', 'labour', 'neet', 'centres'] as const;
export type YouthTab = (typeof YOUTH_TABS)[number];

/** The open Youth page tab from a query string (`?tab=`); anything else means Population. */
export function parseYouthTab(search: string): YouthTab {
  const v = new URLSearchParams(search).get('tab');
  return (YOUTH_TABS as readonly string[]).includes(v ?? '') ? (v as YouthTab) : 'population';
}

/** The open tab, kept in `?tab=` beside `?district=` so a link opens "NEET, Gicumbi". */
export function useYouthTab(): [YouthTab, (tab: YouthTab) => void] {
  const [params, setParams] = useSearchParams();
  const tab = parseYouthTab(params.toString());
  const select = useCallback((next: YouthTab) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (next === 'population') p.delete('tab');
      else p.set('tab', next);
      return p;
    }, { replace: true });
  }, [setParams]);
  return [tab, select];
}
