import { ChevronRight, MapPin, X } from 'lucide-react';
import { CODE_LENGTH, PROVINCES, ancestor, type AdminUnit, type AreaLevel, type DistrictUnits } from '../data/area';

interface Props {
  /** The picked area's code, or null for all of Rwanda. */
  code: string | null;
  onChange: (code: string | null) => void;
  districts: { id: string; name: string }[];
  /** Sectors, cells and villages of the picked district (null until a district is picked and loaded). */
  units: DistrictUnits | null;
  unitsFailed?: boolean;
}

const LABEL: Record<AreaLevel, string> = { province: 'Province', district: 'District', sector: 'Sector', cell: 'Cell', village: 'Village' };
const ALL: Record<AreaLevel, string> = {
  province: 'All provinces', district: 'All districts', sector: 'All sectors', cell: 'All cells', village: 'All villages',
};

/**
 * Province › District › Sector › Cell › Village. Each list shows the places inside the one before it;
 * changing a level clears the levels below it, and "All …" goes back up a level.
 */
export default function AreaPicker({ code, onChange, districts, units, unitsFailed = false }: Props) {
  const at = (level: AreaLevel) => (code && code.length >= CODE_LENGTH[level] ? ancestor(code, level) : '');
  const options: Record<AreaLevel, AdminUnit[]> = {
    province: PROVINCES,
    district: at('province') ? districts.filter((d) => d.id.startsWith(at('province'))).map((d) => ({ code: d.id, name: d.name })) : [],
    sector: at('district') ? units?.sectors ?? [] : [],
    cell: at('sector') ? (units?.cells ?? []).filter((c) => c.code.startsWith(at('sector'))) : [],
    village: at('cell') ? (units?.villages ?? []).filter((v) => v.code.startsWith(at('cell'))) : [],
  };
  const parent: Record<AreaLevel, string | null> = { province: null, district: at('province'), sector: at('district'), cell: at('sector'), village: at('cell') };
  const levels: AreaLevel[] = ['province', 'district', 'sector', 'cell', 'village'];
  const loadingUnits = !!at('district') && !units && !unitsFailed;

  return (
    <div className="flex w-full flex-wrap items-center gap-1 rounded-xl border border-line bg-card p-1 shadow-card sm:w-auto" role="group" aria-label="Filter by location">
      <span className="hidden h-8 w-8 place-items-center text-accent sm:grid" aria-hidden><MapPin size={16} /></span>
      {levels.map((level, i) => {
        const enabled = level === 'province' || !!parent[level];
        const value = at(level);
        const waiting = loadingUnits && (level === 'sector');
        return (
          <div key={level} className="flex min-w-[calc(50%-0.25rem)] flex-1 items-center sm:min-w-0 sm:flex-none">
            {i > 0 && <ChevronRight size={14} className="mx-0.5 hidden text-muted sm:block" aria-hidden />}
            <label className="sr-only" htmlFor={`area-${level}`}>{LABEL[level]}</label>
            <select id={`area-${level}`} value={value} disabled={!enabled || waiting}
              onChange={(e) => onChange(e.target.value || parent[level] || null)}
              className={`h-9 w-full min-w-0 truncate rounded-lg sm:h-8 sm:w-auto sm:max-w-[11rem] border-0 bg-transparent py-0 pl-2 pr-7 text-base outline-none sm:text-sm transition hover:bg-surface focus:bg-surface focus:ring-2 focus:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-45 ${value ? 'font-semibold text-ink' : 'text-ink2'}`}>
              <option value="">{waiting ? 'Loading…' : enabled ? ALL[level] : LABEL[level]}</option>
              {options[level].map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
            </select>
          </div>
        );
      })}
      {code && (
        <button type="button" onClick={() => onChange(null)} title="Show all of Rwanda"
          className="ml-auto flex h-8 items-center gap-1 rounded-lg px-2 sm:ml-1 text-xs font-medium text-muted hover:bg-surface hover:text-ink">
          <X size={14} aria-hidden /> Clear
        </button>
      )}
      {unitsFailed && <span className="px-2 text-xs text-amber-600">Sectors could not be loaded.</span>}
    </div>
  );
}
