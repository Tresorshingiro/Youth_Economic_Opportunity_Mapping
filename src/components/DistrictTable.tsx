import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { DistrictRate } from '../data/gaps';
import { fmtDensity } from '../data/density';
import { fmt } from '../lib/format';

type Col = 'name' | 'province' | 'youth' | 'count' | 'rate';

const COLS: { key: Col; label: string; num: boolean }[] = [
  { key: 'name', label: 'District', num: false },
  { key: 'province', label: 'Province', num: false },
  { key: 'youth', label: 'Youth 16–30', num: true },
  { key: 'count', label: 'Sites', num: true },
  { key: 'rate', label: 'Per 10,000 youth', num: true },
];

export const ratioLabel = (r: number | null) => (r === null ? '—' : `${r < 10 ? r.toFixed(1) : Math.round(r)}×`);

/**
 * Every district in scope: youth, sites, sites per 10,000 youth and the comparison with Rwanda, ranked by
 * rate. Headers sort; a row picks its district.
 */
export default function DistrictTable({ rows, national, selected, onPick }: {
  rows: DistrictRate[];
  national: number | null;
  selected: string | null;
  onPick: (id: string) => void;
}) {
  const [sort, setSort] = useState<{ col: Col; desc: boolean }>({ col: 'rate', desc: true });
  const rank = useMemo(() => new Map([...rows].filter((r) => r.rate !== null).sort((a, b) => b.rate! - a.rate!).map((r, i) => [r.id, i + 1])), [rows]);
  const sorted = useMemo(() => {
    const v = (r: DistrictRate) => (sort.col === 'rate' ? r.rate ?? -1 : r[sort.col]);
    return [...rows].sort((a, b) => {
      const x = v(a), y = v(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return (sort.desc ? -c : c) || a.name.localeCompare(b.name);
    });
  }, [rows, sort]);

  const head = (c: (typeof COLS)[number]) => {
    const on = sort.col === c.key;
    return (
      <th key={c.key} scope="col" aria-sort={on ? (sort.desc ? 'descending' : 'ascending') : 'none'} className={`px-2.5 py-2 font-semibold ${c.num ? 'text-right' : 'text-left'}`}>
        <button type="button" onClick={() => setSort({ col: c.key, desc: on ? !sort.desc : c.num })}
          className={`inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-ink ${on ? 'text-ink' : ''}`}>
          {c.label}
          {on && (sort.desc ? <ArrowDown size={11} aria-hidden /> : <ArrowUp size={11} aria-hidden />)}
        </button>
      </th>
    );
  };

  return (
    <div className="-mx-3 overflow-x-auto sm:-mx-4">
      <table className="w-full min-w-[620px] border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line text-[10.5px] text-muted">
            <th scope="col" className="px-2.5 py-2 text-right font-semibold uppercase tracking-[0.06em] sm:pl-4">Rank</th>
            {COLS.map(head)}
            <th scope="col" className="px-2.5 py-2 text-right font-semibold uppercase tracking-[0.06em] sm:pr-4" title="The district's rate divided by Rwanda's rate for this category">
              vs Rwanda{national !== null ? ` (${fmtDensity(national)})` : ''}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const on = r.id === selected;
            const gap = r.ratio !== null && r.ratio < 1;
            return (
              <tr key={r.id} aria-selected={on} onClick={() => onPick(r.id)}
                className={`cursor-pointer border-b border-line/60 transition last:border-0 ${on ? 'bg-accent-soft' : 'hover:bg-surface'}`}>
                <td className="tabular px-2.5 py-1.5 text-right text-muted sm:pl-4">{rank.get(r.id) ?? '—'}</td>
                <td className={`px-2.5 py-1.5 font-medium ${on ? 'text-accent-strong' : 'text-ink'}`}>{r.name}</td>
                <td className="px-2.5 py-1.5 text-ink2">{r.province}</td>
                <td className="tabular px-2.5 py-1.5 text-right text-ink2">{r.youth > 0 ? fmt(r.youth) : '—'}</td>
                <td className="tabular px-2.5 py-1.5 text-right text-ink2">{fmt(r.count)}</td>
                <td className="tabular px-2.5 py-1.5 text-right font-medium text-ink">{r.rate === null ? '—' : fmtDensity(r.rate)}</td>
                <td className="tabular px-2.5 py-1.5 text-right sm:pr-4">
                  <span className={`inline-block min-w-[3.25rem] rounded-full px-2 py-0.5 text-center text-xs font-semibold ${
                    r.ratio === null ? 'text-muted' : r.count === 0 ? 'bg-surface text-muted' : gap ? 'bg-gap-soft text-gap' : 'bg-accent-soft text-accent-strong'}`}>
                    {r.count === 0 && r.ratio !== null ? 'None' : ratioLabel(r.ratio)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
