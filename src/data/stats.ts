/**
 * National youth statistics from the "YOUTH STATISTICAL" tables behind the Ministry's MOYA HUB statistics page
 * (EICV5/EICV7 household surveys and the Labour Force Survey). Each table packs several small datasets into one
 * sheet, a row filling only its own dataset's columns, so each parser picks the rows that carry its columns.
 * The figures are national (some by province or urban/rural): no district breakdown.
 */

type Row = Record<string, unknown>;

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const has = (r: Row, k: string) => num(r[k]) !== null || (typeof r[k] === 'string' && str(r[k]) !== '');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Survey rounds typed as "Aug-23" came back from a spreadsheet as "23-Aug": give back "Aug 2023". */
export function normalisePeriod(p: unknown): string {
  const s = str(p);
  const m = /^(\d{2})-([A-Za-z]{3})$/.exec(s);
  if (m && MONTHS.includes(m[2])) return `${m[2]} 20${m[1]}`;
  return s;
}

/** Sort key for "Aug 2023" rounds (and plain years). */
export const periodKey = (p: string) => {
  const m = /^([A-Za-z]{3}) (\d{4})$/.exec(p);
  return m ? Number(m[2]) * 12 + MONTHS.indexOf(m[1]) : (Number(p.slice(0, 4)) || 0) * 12;
};
const byPeriod = <T extends { period: string }>(a: T, b: T) => periodKey(a.period) - periodKey(b.period);

/** "Estern Province" → "Eastern", "City of Kigali" / "Kigali" → "Kigali", "East" → "Eastern". */
export function shortProvince(name: unknown): string {
  const s = str(name).replace(/^Estern\b/i, 'Eastern').replace(/\s*Province$/i, '');
  if (/kigali/i.test(s)) return 'Kigali';
  const short: Record<string, string> = { east: 'Eastern', west: 'Western', north: 'Northern', south: 'Southern' };
  return short[s.toLowerCase()] ?? s;
}

const isNational = (p: string) => /^rwanda$/i.test(p.trim());

/* ------------------------------------------------------------------ Population */

export interface Population {
  /** Youth 16–30 in EICV5 (2018) and EICV7 (2025), total and by sex. */
  rounds: { label: string; year: string; total: number | null; male: number | null; female: number | null }[];
  /** Share of youth per age group, with the sex split inside each group (%). */
  byAge: { age: string; pct: number; male: number | null; female: number | null }[];
  byProvince: { province: string; pct: number }[];
}

export function parsePopulation(rows: Row[]): Population {
  const row = (label: string) => rows.find((r) => str(r.eicv).toUpperCase() === label);
  const total = row('TOTAL YOUTH');
  const male = row('MALE');
  const female = row('FEMALE');
  return {
    rounds: [
      { label: 'EICV5', year: '2018', total: num(total?.eicv5_2018_), male: num(male?.eicv5_2018_), female: num(female?.eicv5_2018_) },
      { label: 'EICV7', year: '2025', total: num(total?.eicv7_2025_), male: num(male?.eicv7_2025_), female: num(female?.eicv7_2025_) },
    ],
    byAge: rows.filter((r) => has(r, 'age') && has(r, 'age_percentage'))
      .map((r) => ({ age: str(r.age), pct: num(r.age_percentage) ?? 0, male: num(r.age_male), female: num(r.age_frmale) })),
    byProvince: rows.filter((r) => has(r, 'province') && has(r, 'province_percentage'))
      .map((r) => ({ province: shortProvince(r.province), pct: num(r.province_percentage) ?? 0 })),
  };
}

/* ------------------------------------------------------------------ Labour */

export interface Labour {
  latest: { period: string; unemploymentRate: number; labourForce: number; unemployed: number; population: number; participation: number | null } | null;
  previous: { period: string; unemploymentRate: number } | null;
  rounds: { period: string; employed: number; unemployed: number; outside: number }[];
  /** For each status, the share of those youth living in urban and rural areas, per survey round. */
  byArea: { period: string; status: string; urban: number; rural: number }[];
}

const STATUS_ORDER = ['Employed', 'Unemployed', 'Outside labour force'];

export function parseLabour(rows: Row[]): Labour {
  const rounds = new Map<string, { period: string; employed: number; unemployed: number; outside: number }>();
  const participation = new Map<string, number>();
  const rates: { period: string; unemploymentRate: number; labourForce: number; unemployed: number; population: number }[] = [];
  const area = new Map<string, { period: string; status: string; urban: number; rural: number }>();

  for (const r of rows) {
    if (has(r, 'labor_type') && has(r, 'labor_number')) {
      const period = normalisePeriod(r.labor_type_period);
      const round = rounds.get(period) ?? { period, employed: 0, unemployed: 0, outside: 0 };
      const type = str(r.labor_type).toUpperCase();
      const n = num(r.labor_number) ?? 0;
      if (type === 'EMPLOYED') round.employed = n;
      else if (type === 'UNEMPLOYED') round.unemployed = n;
      else if (type.startsWith('OUTSIDE')) round.outside = n;
      rounds.set(period, round);
    }
    if (/^labour force$/i.test(str(r.labor_category))) {
      const v = num(r.labor_cat_percentage);
      if (v !== null) participation.set(normalisePeriod(r.labor_cat_period), v);
    }
    if (has(r, 'unemployment_rate')) {
      rates.push({
        period: normalisePeriod(r.date_unemployment),
        unemploymentRate: num(r.unemployment_rate) ?? 0,
        labourForce: num(r.labour_force) ?? 0,
        unemployed: num(r.unemployed) ?? 0,
        population: num(r.total_youth_population) ?? 0,
      });
    }
    if (has(r, 'labour_emply_percentage') && has(r, 'labor_area_type')) {
      const period = normalisePeriod(r.labor_period);
      const raw = str(r.labor_area_type);
      const status = STATUS_ORDER.find((s) => s.toLowerCase() === raw.toLowerCase()) ?? raw;
      const key = `${period}|${status}`;
      const entry = area.get(key) ?? { period, status, urban: 0, rural: 0 };
      if (/urban/i.test(str(r.residential_area))) entry.urban = num(r.labour_emply_percentage) ?? 0;
      else entry.rural = num(r.labour_emply_percentage) ?? 0;
      area.set(key, entry);
    }
  }

  rates.sort(byPeriod);
  const last = rates.at(-1);
  const before = rates.length > 1 ? rates.at(-2)! : null;
  return {
    latest: last ? { ...last, participation: participation.get(last.period) ?? null } : null,
    previous: before ? { period: before.period, unemploymentRate: before.unemploymentRate } : null,
    rounds: [...rounds.values()].sort(byPeriod),
    byArea: [...area.values()].sort((a, b) => byPeriod(a, b) || STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)),
  };
}

/* ------------------------------------------------------------------ Economic activity */

export interface Economy {
  /** Broad branch of work: share of all working youth, and within each sex and area (each group sums to 100). */
  activities: { activity: string; share: number; male: number; female: number; urban: number; rural: number }[];
  /** Institutional sector of the job (% of working youth). */
  employers: { sector: string; pct: number }[];
  period: string;
}

export function parseEconomy(rows: Row[]): Economy {
  const activities = rows.filter((r) => has(r, 'economic_activity'));
  return {
    activities: activities.map((r) => ({
      activity: /^service$/i.test(str(r.economic_activity)) ? 'Services' : str(r.economic_activity),
      share: num(r.economy_percentage) ?? 0,
      male: num(r.work_male) ?? 0,
      female: num(r.worker_female) ?? 0,
      urban: num(r.worker_urban) ?? 0,
      rural: num(r.worker_rural) ?? 0,
    })),
    employers: rows
      .filter((r) => has(r, 'eco_porportion_workers'))
      .map((r) => ({ sector: str(r.sector), pct: num(r.eco_porportion_workers) ?? 0 }))
      .sort((a, b) => b.pct - a.pct),
    period: str(activities[0]?.eco_period) || 'EICV7',
  };
}

/* ------------------------------------------------------------------ Education */

export interface Education {
  national: { literacy: number; literacyBefore: number | null; technical: number | null; technicalBefore: number | null; year: string; yearBefore: string | null } | null;
  byProvince: { province: string; literacy: number; literacyBefore: number | null; technical: number | null; technicalBefore: number | null }[];
  /** Promotion, repetition and dropout rates per school level (%). */
  rates: { level: string; dropout: number; repetition: number; promotion: number }[];
  ratesYear: string;
  /** Higher learning graduates per academic year, by sex. */
  graduates: { year: string; male: number; female: number }[];
}

const LEVEL_ORDER = ['Primary', 'Lower Secondary', 'Upper Secondary', 'Overall'];

export function parseEducation(rows: Row[]): Education {
  const lit = rows.filter((r) => has(r, 'leteracy_percentage'));
  const years = [...new Set(lit.map((r) => str(r.leteracy_year)))].sort();
  const now = years.at(-1) ?? '';
  const before = years.length > 1 ? years.at(-2)! : null;
  const pick = (year: string | null, place: (p: string) => boolean) => lit.find((r) => str(r.leteracy_year) === year && place(str(r.leteracy_province)));

  const natNow = pick(now, isNational);
  const natBefore = pick(before, isNational);
  const byProvince = lit
    .filter((r) => str(r.leteracy_year) === now && !isNational(str(r.leteracy_province)))
    .map((r) => {
      const old = pick(before, (p) => p === str(r.leteracy_province));
      return {
        province: shortProvince(r.leteracy_province),
        literacy: num(r.leteracy_percentage) ?? 0,
        literacyBefore: old ? num(old.leteracy_percentage) : null,
        technical: num(r.attended_technical_perc),
        technicalBefore: old ? num(old.attended_technical_perc) : null,
      };
    })
    .sort((a, b) => b.literacy - a.literacy);

  const rateRows = rows.filter((r) => has(r, 'education_level') && has(r, 'dropout_rate'));
  const rates = rateRows
    .map((r) => ({
      level: /^overall$/i.test(str(r.education_level)) ? 'Overall' : str(r.education_level),
      dropout: num(r.dropout_rate) ?? 0,
      repetition: num(r.repetition_rate) ?? 0,
      promotion: num(r.promotion_rate) ?? 0,
    }))
    .sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level));

  const grads = new Map<string, { year: string; male: number; female: number }>();
  for (const r of rows.filter((x) => has(x, 'hl_year') && has(x, 'hl_learner'))) {
    const year = str(r.hl_year);
    const g = grads.get(year) ?? { year, male: 0, female: 0 };
    if (/^f/i.test(str(r.hl_gender))) g.female = num(r.hl_learner) ?? 0;
    else g.male = num(r.hl_learner) ?? 0;
    grads.set(year, g);
  }

  return {
    national: natNow
      ? {
        literacy: num(natNow.leteracy_percentage) ?? 0,
        literacyBefore: natBefore ? num(natBefore.leteracy_percentage) : null,
        technical: num(natNow.attended_technical_perc),
        technicalBefore: natBefore ? num(natBefore.attended_technical_perc) : null,
        year: now,
        yearBefore: before,
      }
      : null,
    byProvince,
    rates,
    ratesYear: rateRows.map((r) => str(r.edu_year)).find((y) => /^\d{4}$/.test(y)) ?? '',
    graduates: [...grads.values()].sort((a, b) => a.year.localeCompare(b.year)),
  };
}

/* ------------------------------------------------------------------ NEET */

export interface Neet {
  /** One entry per survey round: rate, count and each sex's share of NEET youth (female + male = 100). */
  rounds: { period: string; rate: number; count: number; population: number; female: number; male: number }[];
  /** Highest level attained by NEET youth (% of NEET youth), per round. */
  byEducation: { period: string; levels: { level: string; pct: number }[] }[];
  poverty: { youthBelowLine: number | null; youthExtreme: number | null; overallBelowLine: number | null; overallExtreme: number | null };
}

export function parseNeet(rows: Row[]): Neet {
  const rounds = rows
    .filter((r) => has(r, 'youth_neet_percentage'))
    .map((r) => ({
      period: normalisePeriod(r.date_unemployment),
      rate: num(r.youth_neet_percentage) ?? 0,
      count: num(r.total_youth_neet) ?? 0,
      population: num(r.total_youth_population) ?? 0,
      female: num(r.neet_female) ?? 0,
      male: num(r.neet_male) ?? 0,
    }))
    .sort(byPeriod);

  const edu = rows.filter((r) => has(r, 'neet_education_level'));
  const eduRounds = [...new Set(edu.map((r) => normalisePeriod(r.neet_period_attainment)))].sort((a, b) => periodKey(a) - periodKey(b));
  const byEducation = eduRounds.map((period) => ({
    period,
    levels: edu.filter((r) => normalisePeriod(r.neet_period_attainment) === period)
      .map((r) => ({ level: str(r.neet_education_level), pct: num(r.neet_edu_percentage) ?? 0 })),
  }));

  const pov = (category: RegExp, status: RegExp) => {
    const r = rows.find((x) => category.test(str(x.pov_category)) && status.test(str(x.poverty_status)));
    return r ? num(r.percentage) : null;
  };
  return {
    rounds,
    byEducation,
    poverty: {
      youthBelowLine: pov(/^youth/i, /below/i),
      youthExtreme: pov(/^youth/i, /extreme/i),
      overallBelowLine: pov(/^overall/i, /below/i),
      overallExtreme: pov(/^overall/i, /extreme/i),
    },
  };
}

/** The NEET rate within each group of youth (LFS 2025, national): by sex, education and subsistence farming. */
export interface NeetGroup {
  /** The block it belongs to, e.g. "Sex" (the table's "By sex"). */
  category: string;
  /** The group as the chart names it, e.g. "Upper secondary" or "Took part". */
  group: string;
  /** NEET youth as a share of the youth in this group. */
  rate: number;
}

export function parseNeetGroups(rows: Row[]): NeetGroup[] {
  return rows
    .filter((r) => has(r, 'neet_rate_2025') && str(r.category) && str(r.grouping))
    .map((r) => ({ order: num(r.no_) ?? num(r.objectid) ?? 0, r }))
    .sort((a, b) => a.order - b.order)
    .map(({ r }) => {
      const group = str(r.grouping).trim();
      return {
        category: str(r.category).trim().replace(/^by\s+/i, '').replace(/^./, (c) => c.toUpperCase()),
        // The farming rows are whole sentences; the block's heading already says what they are about.
        group: /^did not particip/i.test(group) ? 'Did not take part' : /^particip/i.test(group) ? 'Took part' : group,
        rate: num(r.neet_rate_2025) ?? 0,
      };
    });
}

/** A group's rate, by its block and name (case ignored), or null. */
export function neetGroupRate(groups: NeetGroup[] | null | undefined, category: RegExp, group: RegExp): number | null {
  return groups?.find((g) => category.test(g.category) && group.test(g.group))?.rate ?? null;
}

/** NEET young women and men in a round, from each sex's share of the NEET total. */
export function neetBySex(r: Neet['rounds'][number]): { female: number; male: number } {
  const parts = r.female + r.male;
  if (!parts || !r.count) return { female: 0, male: 0 };
  const female = Math.round((r.count * r.female) / parts);
  return { female, male: r.count - female };
}

/* ------------------------------------------------------------------ ICT */

export interface Ict {
  national: { computerLiteracy: number | null; computerLiteracyBefore: number | null; internetUse: number | null; year: string; yearBefore: string | null };
  byProvince: { province: string; now: number; before: number | null }[];
  internet: { area: string; pct: number }[];
  internetYear: string;
}

export function parseIct(rows: Row[]): Ict {
  const comp = rows.filter((r) => has(r, 'computer_literacy_perc'));
  const years = [...new Set(comp.map((r) => str(r.year_eicv)))].sort();
  const now = years.at(-1) ?? '';
  const before = years.length > 1 ? years.at(-2)! : null;
  const pick = (year: string | null, place: (p: string) => boolean) => comp.find((r) => str(r.year_eicv) === year && place(str(r.province)));

  const net = rows.filter((r) => has(r, 'internet_use_perc'));
  const natNet = net.find((r) => isNational(str(r.residential_areas)));
  return {
    national: {
      computerLiteracy: num(pick(now, isNational)?.computer_literacy_perc),
      computerLiteracyBefore: num(pick(before, isNational)?.computer_literacy_perc),
      internetUse: natNet ? num(natNet.internet_use_perc) : null,
      year: now,
      yearBefore: before,
    },
    byProvince: comp
      .filter((r) => str(r.year_eicv) === now && !isNational(str(r.province)))
      .map((r) => ({
        province: shortProvince(r.province),
        now: num(r.computer_literacy_perc) ?? 0,
        before: num(pick(before, (p) => p === str(r.province))?.computer_literacy_perc),
      }))
      .sort((a, b) => b.now - a.now),
    internet: net
      .map((r) => ({ area: isNational(str(r.residential_areas)) ? 'Rwanda' : /urban/i.test(str(r.residential_areas)) ? 'Urban' : 'Rural', pct: num(r.internet_use_perc) ?? 0 }))
      .sort((a, b) => ['Urban', 'Rural', 'Rwanda'].indexOf(a.area) - ['Urban', 'Rural', 'Rwanda'].indexOf(b.area)),
    internetYear: str(net[0]?.internet_year),
  };
}
