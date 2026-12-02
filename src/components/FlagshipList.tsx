import { MapPin, MapPinOff } from 'lucide-react';
import { located, type Flagship } from '../data/flagships';
import { fmt } from '../lib/format';

const STATUS_STYLE: Record<string, string> = {
  operational: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'land secured': 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  planned: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
};

function Status({ value }: { value: string | null }) {
  const style = value ? STATUS_STYLE[value.toLowerCase()] : undefined;
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${style ?? 'bg-surface text-muted'}`}>
      {value ?? 'Not recorded'}
    </span>
  );
}

/**
 * Every flagship site in the area, grouped by project, with what it produces, its status and the youth it
 * involves. Sites with no location yet are listed (nationally) but cannot be on the map.
 */
export default function FlagshipList({ sites, unlocated, onPickDistrict }: {
  sites: Flagship[];
  /** Sites with no district yet, shown when no area is picked. */
  unlocated: Flagship[];
  onPickDistrict: (id: string) => void;
}) {
  const rows = [...sites, ...unlocated];
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">No flagship sites in this area.</p>;
  const projects = [...new Set(rows.map((s) => s.project))];

  return (
    <div className="-mx-3 overflow-x-auto px-3 sm:-mx-4 sm:px-4">
      <table className="w-full min-w-[560px] text-left text-xs">
        <thead className="text-[10.5px] uppercase tracking-wide text-muted">
          <tr className="border-b border-line">
            <th className="py-1.5 pr-3 font-semibold">Site</th>
            <th className="py-1.5 pr-3 font-semibold">Activity</th>
            <th className="py-1.5 pr-3 font-semibold">Where</th>
            <th className="py-1.5 pr-3 font-semibold">Status</th>
            <th className="py-1.5 text-right font-semibold">Youth</th>
          </tr>
        </thead>
        {projects.map((p) => (
          <tbody key={p} className="border-b border-line last:border-0">
            <tr>
              <th colSpan={5} className="pb-1 pt-2.5 text-[11px] font-semibold text-ink">
                {p} <span className="font-normal text-muted">· {rows.filter((s) => s.project === p).length} site{rows.filter((s) => s.project === p).length === 1 ? '' : 's'}</span>
              </th>
            </tr>
            {rows.filter((s) => s.project === p).map((s) => {
              const where = located(s);
              return (
                <tr key={s.siteId} className="align-top text-ink2">
                  <td className="py-1.5 pr-3">
                    <p className="font-medium text-ink">{s.siteName ?? s.siteType}</p>
                    <p className="text-[11px] text-muted">{s.siteName ? `${s.siteType} · ` : ''}{s.siteId}</p>
                  </td>
                  <td className="py-1.5 pr-3">
                    {s.activity ?? '—'}
                    {(s.capacity || s.areaHa !== null) && (
                      <p className="text-[11px] text-muted">{[s.capacity, s.areaHa !== null ? `${fmt(s.areaHa)} ha` : null].filter(Boolean).join(' · ')}</p>
                    )}
                  </td>
                  <td className="py-1.5 pr-3">
                    {where === 'none' ? (
                      <span className="inline-flex items-center gap-1 text-muted" title={s.notes ?? undefined}>
                        <MapPinOff size={12} aria-hidden /> To be located
                      </span>
                    ) : (
                      <button type="button" onClick={() => s.districtId && onPickDistrict(s.districtId)}
                        title={where === 'sector' ? 'Mapped at the centre of its sector' : 'Mapped at the centre of its district'}
                        className="inline-flex items-start gap-1 text-left hover:text-accent">
                        <MapPin size={12} className="mt-0.5 shrink-0" aria-hidden />
                        <span>{where === 'sector' ? `${s.sector}, ${s.district}` : s.district}</span>
                      </button>
                    )}
                  </td>
                  <td className="py-1.5 pr-3"><Status value={s.status} /></td>
                  <td className="tabular py-1.5 text-right">{s.youthJobs !== null ? fmt(s.youthJobs) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}
