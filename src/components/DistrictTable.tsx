import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, FileDown } from 'lucide-react';
import type { DistrictRate } from '../data/gaps';
import { fmtDensity } from '../data/density';
import { fmt } from '../lib/format';

/** A column after "Sites": a figure per district (a layer's sites, a park area, job seekers…); null shows a dash. */
export interface ExtraColumn {
  key: string;
  label: string;
  value: (districtId: string) => number | null;
  format?: (n: number) => string;
}

interface Col {
  key: string;
  /** In the CSV only (the province, when extra columns need the room). */
  csvOnly?: boolean;
  label: string;
  num: boolean;
  get: (r: DistrictRate) => string | number | null;
  show: (r: DistrictRate) => string;
}

/**
 * Every district in scope: youth, sites, any extra columns and sites per 10,000 youth, ranked by rate. Headers
 * sort; a row picks its district. With `csvName`, a button saves the table as it is sorted, as a CSV file.
 */
export default function DistrictTable({ rows, selected, onPick, extra = [], csvName }: {
  rows: DistrictRate[];
  selected: string | null;
  onPick: (id: string) => void;
  extra?: ExtraColumn[];
  csvName?: string;
}) {
  const cols: Col[] = useMemo(() => [
    { key: 'name', label: 'District', num: false, get: (r) => r.name, show: (r) => r.name },
    { key: 'province', label: 'Province', num: false, csvOnly: extra.length > 0, get: (r) => r.province, show: (r) => r.province },
    { key: 'youth', label: 'Youth 16–30', num: true, get: (r) => r.youth, show: (r) => (r.youth > 0 ? fmt(r.youth) : '—') },
    { key: 'count', label: extra.length ? 'All sites' : 'Sites', num: true, get: (r) => r.count, show: (r) => fmt(r.count) },
    ...extra.map((c): Col => ({
      key: `x:${c.key}`, label: c.label, num: true, get: (r) => c.value(r.id),
      show: (r) => { const v = c.value(r.id); return v === null ? '—' : (c.format ?? fmt)(v); },
    })),
    { key: 'rate', label: 'Per 10,000 youth', num: true, get: (r) => r.rate, show: (r) => (r.rate === null ? '—' : fmtDensity(r.rate)) },
  ], [extra]);
  const [sort, setSort] = useState<{ col: string; desc: boolean }>({ col: 'rate', desc: true });
  const rank = useMemo(() => new Map([...rows].filter((r) => r.rate !== null).sort((a, b) => b.rate! - a.rate!).map((r, i) => [r.id, i + 1])), [rows]);
  const sorted = useMemo(() => {
    const col = cols.find((c) => c.key === sort.col) ?? cols[cols.length - 1];
    const v = (r: DistrictRate) => col.get(r) ?? -1;
    return [...rows].sort((a, b) => {
      const x = v(a), y = v(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return (sort.desc ? -c : c) || a.name.localeCompare(b.name);
    });
  }, [rows, sort, cols]);

  const download = () => {
    const cell = (v: string | number | null) => {
      const s = v === null ? '' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : v;
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      ['Rank', ...cols.map((c) => c.label)].map(cell).join(','),
      ...sorted.map((r) => [rank.get(r.id) ?? null, ...cols.map((c) => c.get(r))].map(cell).join(',')),
    ];
    // A byte-order mark so Excel reads the en dashes and accents as UTF-8.
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${csvName}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const head = (c: Col) => {
    const on = sort.col === c.key;
    return (
      <th key={c.key} scope="col" aria-sort={on ? (sort.desc ? 'descending' : 'ascending') : 'none'}
        className={`px-2.5 py-2 font-semibold ${c.num ? 'text-right' : 'text-left'} ${c.key === 'name' ? 'sticky left-0 z-10 bg-card' : ''}`}>
        <button type="button" onClick={() => setSort({ col: c.key, desc: on ? !sort.desc : c.num })}
          className={`tap inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-ink ${on ? 'text-ink' : ''} ${c.num ? 'text-right' : ''}`}>
          {c.label}
          {on && (sort.desc ? <ArrowDown size={11} aria-hidden /> : <ArrowUp size={11} aria-hidden />)}
        </button>
      </th>
    );
  };

  return (
    <div>
      {csvName && (
        <div className="mb-2 flex justify-end">
          <button type="button" onClick={download}
            className="tap inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-xs font-medium text-ink2 transition hover:border-accent hover:text-accent">
            <FileDown size={13} aria-hidden /> Download CSV
          </button>
        </div>
      )}
      <div className="-mx-3 overflow-x-auto sm:-mx-4">
        <table className="w-full min-w-[520px] border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-[10.5px] text-muted">
              <th scope="col" className="px-2.5 py-2 text-right font-semibold uppercase tracking-[0.06em] sm:pl-4">Rank</th>
              {cols.filter((c) => !c.csvOnly).map(head)}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const on = r.id === selected;
              return (
                <tr key={r.id} aria-selected={on} onClick={() => onPick(r.id)}
                  className={`group cursor-pointer border-b border-line/60 transition last:border-0 ${on ? 'bg-accent-soft' : 'hover:bg-surface'}`}>
                  <td className="tabular px-2.5 py-1.5 text-right text-muted sm:pl-4">{rank.get(r.id) ?? '—'}</td>
                  {cols.filter((c) => !c.csvOnly).map((c) => (
                    <td key={c.key} className={
                      c.key === 'name' ? `sticky left-0 whitespace-nowrap px-2.5 py-1.5 font-medium ${on ? 'bg-accent-soft text-accent-strong' : 'bg-card text-ink group-hover:bg-surface'}`
                        : c.key === 'rate' ? 'tabular px-2.5 py-1.5 text-right font-medium text-ink sm:pr-4'
                          : `${c.num ? 'tabular text-right' : 'whitespace-nowrap'} px-2.5 py-1.5 text-ink2`
                    }>{c.show(r)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
