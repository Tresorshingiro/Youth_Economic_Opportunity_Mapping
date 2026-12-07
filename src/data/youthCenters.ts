/**
 * Youth centres (Hosted/Youth_Centers): layer 0 holds the centres (points), table 1 their monthly activity reports
 * (one row per centre, programme and month, with attendances by sex). Read once and cleaned here:
 *
 * - The centre list repeats a few centres (Gatsibo, Kimisagara, AGR Gikondo), one with a latitude of 198: each
 *   centre is kept once, with the first valid position.
 * - Programme names are spelt several ways ("IPC & Peer Education" / "IPC and Peer Education", "Job desk" /
 *   "Job Desk"): they are merged by a normalised key and grouped into themes.
 * - Health results (HIV positive, new cases, condoms handed out) are not attendances: they are kept apart. HIV test
 *   results are never shown; the other health figures follow the province or district picked, never per centre.
 * - A row's attendance is male + female; where both are blank its total is used (sex not recorded).
 */
import { shortProvince } from './stats';

type Row = Record<string, unknown>;

const num = (v: unknown) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const key = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export const CENTRE_FIELDS = 'objectid,globalid,name,province,district,sector,cell,lonitude,latitude';
export const ACTIVITY_FIELDS = 'objectid,parentglobalid,youth_center,activity,male,female,total,month_inte,month,quarter,year';

export interface Centre {
  id: string;
  name: string;
  province: string;
  district: string;
  sector: string;
  lon: number | null;
  lat: number | null;
}

/** Inside Rwanda's bounding box (a typed latitude of 198 is not). */
const inRwanda = (lon: number | null, lat: number | null) => lon !== null && lat !== null && lon > 28.8 && lon < 31 && lat > -2.9 && lat < -1;

/** Centres once each; `alias` maps every global id (duplicates included) to the centre kept. */
export function parseCentres(rows: Row[]): { centres: Centre[]; alias: Map<string, string> } {
  const kept = new Map<string, Centre>();
  const alias = new Map<string, string>();
  for (const r of rows) {
    const name = str(r.name);
    if (!name) continue;
    const k = `${key(name)}|${key(str(r.district))}`;
    const lon = num(r.lonitude);
    const lat = num(r.latitude);
    const valid = inRwanda(lon, lat);
    const id = str(r.globalid).toUpperCase() || `oid-${str(r.objectid)}`;
    const prev = kept.get(k);
    if (!prev) {
      kept.set(k, { id, name, province: shortProvince(r.province), district: str(r.district), sector: str(r.sector), lon: valid ? lon : null, lat: valid ? lat : null });
    } else if (prev.lat === null && valid) {
      prev.lon = lon;
      prev.lat = lat;
    }
    alias.set(id, kept.get(k)!.id);
  }
  return { centres: [...kept.values()].sort((a, b) => a.name.localeCompare(b.name)), alias };
}

export type ThemeId = 'visits' | 'culture' | 'learning' | 'skills' | 'health' | 'other';

/** Themes in a fixed order: the order of the legend and the colours. */
export const THEMES: { id: ThemeId; label: string }[] = [
  { id: 'visits', label: 'Youth-friendly centre visits' },
  { id: 'culture', label: 'Sports, arts & entertainment' },
  { id: 'learning', label: 'Civic education & learning' },
  { id: 'skills', label: 'Skills & jobs' },
  { id: 'health', label: 'Health services' },
  { id: 'other', label: 'Other' },
];

/**
 * Normalised programme key: underscores as spaces, "&" as "and", one space, no space before "(", "Trainings" as
 * "Training", and the "Entretainment" typo fixed.
 */
export function programmeKey(name: string): string {
  return key(name.replace(/_/g, ' ')).replace(/&/g, 'and').replace(/\s+\(/g, '(').replace(/\btrainings\b/g, 'training')
    .replace(/entretainment/g, 'entertainment').replace(/\bcenters\b/g, 'centres').replace(/\s+/g, ' ');
}

/** Rows that count results (people found positive, condoms handed out), not people taking part. */
export const isOutcome = (k: string) => /hiv positive|hiv new|condoms distributed/.test(k);

export function themeOf(k: string): ThemeId {
  if (/vct|\bstis?\b|condom|pregnan|contracept|hepatitis|blood|family planning/.test(k)) return 'health';
  if (/youth friendly/.test(k)) return 'visits';
  if (/\bict\b|computer|sewing|tailor|knit|weld|entrepreneur|job desk|handcraft|soap|driving|saving|vocational|business|hospitality|shoe/.test(k)) return 'skills';
  if (/library|english|korean|civic|mobili|peer|\bipc\b|partner|outreach|behaviou?r|drug/.test(k)) return 'learning';
  if (/sport|video|talent|music|special event|show|troup|\barts?\b|dance/.test(k)) return 'culture';
  return 'other';
}

export interface ActivityRecord {
  centreId: string | null;
  centreName: string;
  programme: string;
  key: string;
  theme: ThemeId;
  outcome: boolean;
  male: number;
  female: number;
  /** Attendances (male + female, or the row's total when sex is not recorded). */
  total: number;
  /** 1 = July … 12 = June (the fiscal year the reports follow). */
  month: number | null;
  quarter: string;
  year: string;
}

export function parseActivities(rows: Row[], alias: Map<string, string>, centres: Centre[] = []): ActivityRecord[] {
  // A report whose parent id is not on the centre list is matched to its centre by name, when the name is unique.
  const byName = new Map<string, string | null>();
  for (const c of centres) byName.set(key(c.name), byName.has(key(c.name)) ? null : c.id);
  const out: ActivityRecord[] = [];
  for (const r of rows) {
    const programme = str(r.activity).replace(/\s+/g, ' ');
    if (!programme) continue;
    const k = programmeKey(programme);
    const male = Math.max(0, num(r.male) ?? 0);
    const female = Math.max(0, num(r.female) ?? 0);
    const total = male + female > 0 ? male + female : Math.max(0, num(r.total) ?? 0);
    const month = num(r.month_inte);
    out.push({
      centreId: alias.get(str(r.parentglobalid).toUpperCase()) ?? byName.get(key(str(r.youth_center))) ?? null,
      centreName: str(r.youth_center),
      programme,
      key: k,
      theme: themeOf(k),
      outcome: isOutcome(k),
      male,
      female,
      total,
      month: month !== null && month >= 1 && month <= 12 ? month : null,
      quarter: str(r.quarter),
      year: str(r.year),
    });
  }
  return out;
}

/** "2023-2024" → "2023–24". */
export const yearLabel = (y: string) => {
  const m = /^(\d{4})\s*-\s*(\d{2})(\d{2})$/.exec(y);
  return m ? `${m[1]}–${m[3]}` : y;
};

/** Reporting years, most reports first, with the quarters each covers. */
export function reportingYears(acts: ActivityRecord[]): { year: string; label: string; rows: number; quarters: string[] }[] {
  const by = new Map<string, { rows: number; quarters: Set<string> }>();
  for (const a of acts) {
    if (!a.year) continue;
    const e = by.get(a.year) ?? { rows: 0, quarters: new Set<string>() };
    e.rows += 1;
    if (a.quarter) e.quarters.add(a.quarter.replace(/^quarter\s*/i, 'Q'));
    by.set(a.year, e);
  }
  return [...by].map(([year, e]) => ({ year, label: yearLabel(year), rows: e.rows, quarters: [...e.quarters].sort() }))
    .sort((a, b) => a.year.localeCompare(b.year));
}

export const FISCAL_MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];

export interface CentreSummary {
  total: number;
  male: number;
  female: number;
  centresReporting: number;
  byTheme: { id: ThemeId; label: string; total: number }[];
  byProgramme: { name: string; theme: ThemeId; male: number; female: number; total: number }[];
  /** Fiscal months, July first. */
  byMonth: { month: string; male: number; female: number; other: number }[];
  byCentre: { id: string | null; name: string; total: number; male: number; female: number }[];
  /**
   * Health service figures for the centres given (counts of people, or of condoms for `condomsDistributed`).
   * HIV test results are deliberately not summarised.
   */
  health: { counselledTested: number; stiScreened: number; condomBeneficiaries: number; condomsDistributed: number; pregnancyTests: number };
}

/**
 * Attendances in one reporting year, for the centres given (null: every centre). Reports whose centre is not on the
 * centre list count nationally but not for any province or district.
 */
export function summarizeCentres(acts: ActivityRecord[], centres: Centre[], year: string | null, only: Set<string> | null): CentreSummary {
  const rows = acts.filter((a) => (!year || a.year === year) && (only === null || (a.centreId !== null && only.has(a.centreId))));
  const people = rows.filter((a) => !a.outcome);
  const sum = (list: ActivityRecord[], f: (a: ActivityRecord) => number) => list.reduce((s, a) => s + f(a), 0);

  // Programmes under their most used spelling.
  const progs = new Map<string, { names: Map<string, number>; theme: ThemeId; male: number; female: number; total: number }>();
  for (const a of people) {
    const p = progs.get(a.key) ?? { names: new Map(), theme: a.theme, male: 0, female: 0, total: 0 };
    p.names.set(a.programme, (p.names.get(a.programme) ?? 0) + 1);
    p.male += a.male;
    p.female += a.female;
    p.total += a.total;
    progs.set(a.key, p);
  }
  const byProgramme = [...progs.values()]
    .filter((p) => p.total > 0)
    .map((p) => ({ name: [...p.names].sort((x, y) => y[1] - x[1])[0][0], theme: p.theme, male: p.male, female: p.female, total: p.total }))
    .sort((a, b) => b.total - a.total);

  const byMonth = FISCAL_MONTHS.map((month, i) => {
    const m = people.filter((a) => a.month === i + 1);
    const male = sum(m, (a) => a.male);
    const female = sum(m, (a) => a.female);
    return { month, male, female, other: sum(m, (a) => a.total) - male - female };
  });

  const names = new Map(centres.map((c) => [c.id, c.name]));
  const cents = new Map<string, { id: string | null; name: string; total: number; male: number; female: number }>();
  for (const a of people) {
    const k = a.centreId ?? `name:${key(a.centreName)}`;
    const c = cents.get(k) ?? { id: a.centreId, name: (a.centreId && names.get(a.centreId)) || a.centreName || 'Unnamed centre', total: 0, male: 0, female: 0 };
    c.total += a.total;
    c.male += a.male;
    c.female += a.female;
    cents.set(k, c);
  }

  const hs = (re: RegExp) => sum(rows.filter((a) => re.test(a.key)), (a) => a.total);
  return {
    total: sum(people, (a) => a.total),
    male: sum(people, (a) => a.male),
    female: sum(people, (a) => a.female),
    centresReporting: [...cents.values()].filter((c) => c.total > 0).length,
    byTheme: THEMES.map((t) => ({ ...t, total: sum(people.filter((a) => a.theme === t.id), (a) => a.total) })).filter((t) => t.total > 0),
    byProgramme,
    byMonth,
    byCentre: [...cents.values()].sort((a, b) => b.total - a.total),
    health: {
      counselledTested: hs(/counsel+ed and tested/),
      stiScreened: hs(/\bstis? screening/),
      condomBeneficiaries: hs(/condoms? beneficiar/),
      condomsDistributed: hs(/condoms distributed/),
      pregnancyTests: hs(/pregnancy test/),
    },
  };
}
