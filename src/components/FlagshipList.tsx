import { MapPin, MapPinOff, Users } from 'lucide-react';
import { located, type Flagship } from '../data/flagships';
import { fmt } from '../lib/format';

/** Site statuses, in the order a project moves through them; each with its pill and its dot/bar colour. */
const STATUSES = [
  { key: 'operational', label: 'Operational', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/25', dot: 'bg-emerald-500 dark:bg-emerald-400' },
  { key: 'land secured', label: 'Land secured', pill: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-400/10 dark:text-sky-300 dark:ring-sky-400/25', dot: 'bg-sky-500 dark:bg-sky-400' },
  { key: 'planned', label: 'Planned', pill: 'bg-amber-50 text-amber-800 ring-amber-600/25 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/25', dot: 'bg-amber-500 dark:bg-amber-400' },
] as const;
const OTHER = { pill: 'bg-surface text-ink2 ring-line', dot: 'bg-slate-400 dark:bg-slate-500' };
const NONE = { label: 'Not recorded', dot: 'bg-slate-200 dark:bg-slate-700' };
const statusOf = (v: string | null) => (v ? STATUSES.find((s) => s.key === v.toLowerCase()) : undefined);

function Status({ value }: { value: string | null }) {
  if (!value) return <span className="text-[11px] text-muted">Status not recorded</span>;
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${statusOf(value)?.pill ?? OTHER.pill}`}>{value}</span>;
}

/** The one value every site shares, or undefined when they differ. */
function shared<T>(sites: Flagship[], get: (s: Flagship) => T): T | undefined {
  const first = get(sites[0]);
  return sites.every((s) => get(s) === first) ? first : undefined;
}

const sizeOf = (s: Flagship) => [s.capacity, s.areaHa !== null ? `${fmt(s.areaHa)} ha` : null].filter(Boolean).join(' · ') || null;
const placeOf = (s: Flagship) => (located(s) === 'sector' ? `${s.sector}, ${s.district}` : s.district);
const youthOf = (sites: Flagship[]) => {
  const known = sites.filter((s) => s.youthJobs !== null);
  return known.length ? known.reduce((a, s) => a + s.youthJobs!, 0) : null;
};

/** A site as a chip: its place (or "To be located"), plus whatever sets it apart from the project's other sites. */
function SiteChip({ site, extra, onPick }: { site: Flagship; extra: string | null; onPick: (id: string) => void }) {
  const where = located(site);
  const tip = [site.siteName, site.siteId, where === 'sector' ? 'Shown as its sector on the map' : where === 'district' ? 'Shown as its district on the map (no sector given)' : null, site.notes]
    .filter(Boolean).join(' · ');
  const body = (
    <>
      {where === 'none' ? <MapPinOff size={12} className="shrink-0" aria-hidden /> : <MapPin size={12} className="shrink-0" aria-hidden />}
      <span>{where === 'none' ? 'To be located' : placeOf(site)}</span>
      {extra && <span className="text-muted">· {extra}</span>}
    </>
  );
  const base = 'tap inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] leading-none';
  if (where === 'none' || !site.districtId) {
    return <span title={tip} className={`${base} border border-dashed border-line text-muted`}>{body}</span>;
  }
  return (
    <button type="button" title={tip} onClick={() => onPick(site.districtId!)}
      className={`${base} border border-line bg-surface text-ink2 transition-colors hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent`}>
      {body}
    </button>
  );
}

function Project({ sites, onPick }: { sites: Flagship[]; onPick: (id: string) => void }) {
  const p = sites[0];
  const name = sites.find((s) => s.projectName)?.projectName;
  const type = shared(sites, (s) => s.siteType);
  const activity = shared(sites, (s) => s.activity);
  const size = shared(sites, sizeOf);
  const status = shared(sites, (s) => s.status);
  const youth = youthOf(sites);
  // On a chip, whatever differs between the project's sites.
  const extra = (s: Flagship) => [activity === undefined ? s.activity : null, size === undefined ? sizeOf(s) : null, status === undefined ? s.status : null]
    .filter(Boolean).join(' · ') || null;

  return (
    <li className="flex h-full flex-col rounded-lg border border-line p-3 transition-colors hover:border-accent/40">
      <div className="flex items-center gap-2">
        <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-accent">{p.project}</span>
        <span className="tabular ml-auto whitespace-nowrap text-[11.5px] text-muted">{sites.length} site{sites.length === 1 ? '' : 's'}</span>
      </div>
      <h4 className="mt-2 text-[13px] font-semibold leading-snug text-ink">{name ?? (sites.length === 1 ? p.siteName : null) ?? p.project}</h4>
      {(type || activity) && (
        <p className="mt-1 text-[12px] leading-relaxed text-ink2">
          {[type, activity].filter(Boolean).join(' · ')}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-ink2">
        {status !== undefined && <Status value={status} />}
        {size && <span className="tabular">{sites.length > 1 ? `${size} per site` : size}</span>}
        {youth !== null && (
          <span className="tabular inline-flex items-center gap-1" title="Youth members / jobs recorded at its sites">
            <Users size={12} aria-hidden />{fmt(youth)} youth
          </span>
        )}
      </div>
      <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
        {sites.map((s) => <SiteChip key={s.siteId} site={s} extra={extra(s)} onPick={onPick} />)}
      </div>
    </li>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-surface px-3 py-2">
      <p className="text-[10.5px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="tabular mt-0.5 text-base font-semibold text-ink">{value}</p>
      {sub && <p className="text-[11px] text-muted">{sub}</p>}
    </div>
  );
}

/** How far the sites are: one bar, each status a segment (in project order), with a legend that counts them. */
function StatusBar({ rows }: { rows: Flagship[] }) {
  const parts = [
    ...STATUSES.map((s) => ({ key: s.key, label: s.label, dot: s.dot, n: rows.filter((r) => statusOf(r.status) === s).length })),
    { key: 'other', label: 'Other', dot: OTHER.dot, n: rows.filter((r) => r.status && !statusOf(r.status)).length },
    { key: 'none', label: NONE.label, dot: NONE.dot, n: rows.filter((r) => !r.status).length },
  ].filter((p) => p.n > 0);
  return (
    <div>
      <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full" role="img"
        aria-label={`Site status: ${parts.map((p) => `${p.n} ${p.label.toLowerCase()}`).join(', ')}`}>
        {parts.map((p) => <span key={p.key} title={`${p.label}: ${p.n}`} className={`h-full ${p.dot}`} style={{ flexGrow: p.n }} />)}
      </div>
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-ink2">
        {parts.map((p) => (
          <li key={p.key} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${p.dot}`} aria-hidden />
            <span>{p.label}</span> <span className="tabular font-semibold text-ink">{p.n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The flagship projects in the area: a summary (projects, sites, how many are on the map, youth recorded, and how
 * far the sites are), then one card per project, with what its sites share said once and each site as a chip for
 * its place. The cards fill the width they are given. Sites with no location yet are listed (nationally) but
 * cannot be on the map.
 */
export default function FlagshipList({ sites, unlocated, onPickDistrict }: {
  sites: Flagship[];
  /** Sites with no district yet, shown when no area is picked. */
  unlocated: Flagship[];
  onPickDistrict: (id: string) => void;
}) {
  const seen = new Set<string>();
  const rows = [...sites, ...unlocated].filter((s) => !seen.has(s.siteId) && seen.add(s.siteId));
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">No flagship sites in this area.</p>;
  const projects = [...new Set(rows.map((s) => s.project))];
  const mapped = rows.filter((s) => located(s) !== 'none').length;
  const youth = youthOf(rows);
  const youthSites = rows.filter((s) => s.youthJobs !== null).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Projects" value={fmt(projects.length)} />
        <Stat label="Sites" value={fmt(rows.length)} />
        <Stat label="On the map" value={fmt(mapped)} sub={rows.length > mapped ? `${fmt(rows.length - mapped)} to be located` : 'All located'} />
        <Stat label="Youth recorded" value={youth !== null ? fmt(youth) : '—'}
          sub={youth !== null ? `at ${fmt(youthSites)} of ${fmt(rows.length)} sites` : 'Not recorded yet'} />
      </div>
      <StatusBar rows={rows} />
      <ul className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
        {projects.map((p) => <Project key={p} sites={rows.filter((s) => s.project === p)} onPick={onPickDistrict} />)}
      </ul>
      <p className="text-[11px] text-muted">Click a place to focus the page on its district.</p>
    </div>
  );
}
