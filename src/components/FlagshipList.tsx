import { MapPin, MapPinOff, Users } from 'lucide-react';
import { located, type Flagship } from '../data/flagships';
import { fmt } from '../lib/format';

const STATUS_STYLE: Record<string, string> = {
  operational: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/25',
  'land secured': 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-400/10 dark:text-sky-300 dark:ring-sky-400/25',
  planned: 'bg-amber-50 text-amber-800 ring-amber-600/25 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/25',
};

function Status({ value }: { value: string | null }) {
  if (!value) return <span className="text-[11px] text-muted">Status not recorded</span>;
  const style = STATUS_STYLE[value.toLowerCase()] ?? 'bg-surface text-ink2 ring-line';
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${style}`}>{value}</span>;
}

/** The one value every site shares, or undefined when they differ. */
function shared<T>(sites: Flagship[], get: (s: Flagship) => T): T | undefined {
  const first = get(sites[0]);
  return sites.every((s) => get(s) === first) ? first : undefined;
}

const sizeOf = (s: Flagship) => [s.capacity, s.areaHa !== null ? `${fmt(s.areaHa)} ha` : null].filter(Boolean).join(' · ') || null;
const placeOf = (s: Flagship) => (located(s) === 'sector' ? `${s.sector}, ${s.district}` : s.district);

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
  const base = 'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] leading-none';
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
  const jobs = sites.filter((s) => s.youthJobs !== null);
  const youth = jobs.reduce((a, s) => a + s.youthJobs!, 0);
  // A single site keeps its own name; on a chip, whatever differs between the sites.
  const extra = (s: Flagship) => [activity === undefined ? s.activity : null, size === undefined ? sizeOf(s) : null, status === undefined ? s.status : null]
    .filter(Boolean).join(' · ') || null;
  const details = [type, activity, size && (sites.length > 1 ? `${size} per site` : size)].filter(Boolean);

  return (
    <li className="py-3 first:pt-1 last:pb-1">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-accent">{p.project}</span>
        <h4 className="min-w-0 flex-1 text-[13px] font-semibold text-ink">{name ?? (sites.length === 1 ? p.siteName : null) ?? p.project}</h4>
        <span className="tabular whitespace-nowrap text-[11.5px] text-muted">
          {sites.length} site{sites.length === 1 ? '' : 's'}
          {jobs.length > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 text-ink2" title="Youth members / jobs recorded at its sites">
              <Users size={12} aria-hidden />{fmt(youth)} youth
            </span>
          )}
        </span>
      </div>
      {(details.length > 0 || status !== undefined) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink2">
          {details.length > 0 && <span>{details.join(' · ')}</span>}
          {status !== undefined && <Status value={status} />}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {sites.map((s) => <SiteChip key={s.siteId} site={s} extra={extra(s)} onPick={onPick} />)}
      </div>
    </li>
  );
}

/**
 * The flagship projects in the area: one row per project, with what its sites share said once, and each site
 * as a chip for its place. Sites with no location yet are listed (nationally) but cannot be on the map.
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

  return (
    <div>
      <p className="mb-1 text-[11.5px] text-muted">
        {fmt(projects.length)} project{projects.length === 1 ? '' : 's'} · {fmt(mapped)} site{mapped === 1 ? '' : 's'} on the map
        {rows.length > mapped && ` · ${fmt(rows.length - mapped)} to be located`}. Pick a place to focus on it.
      </p>
      <ul className="divide-y divide-line">
        {projects.map((p) => <Project key={p} sites={rows.filter((s) => s.project === p)} onPick={onPickDistrict} />)}
      </ul>
    </div>
  );
}
