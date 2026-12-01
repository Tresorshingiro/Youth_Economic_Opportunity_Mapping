/**
 * National youth indicators from the GeoHub "YOUTH STATISTICAL" tables behind the
 * Ministry's Experience Builder statistics page. Each table packs several small
 * datasets into one sheet (a row fills only the columns of its dataset), so each
 * parser picks the rows that carry its columns.
 */

type Row = Record<string, unknown>;

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const has = (r: Row, k: string) => r[k] !== null && r[k] !== undefined && r[k] !== '';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Survey rounds were typed as "Aug-23" and turned into "23-Aug" by a spreadsheet: give back "Aug 2023". */
export function normalisePeriod(p: unknown): string {
  const s = str(p);
  const m = /^(\d{2})-([A-Za-z]{3})$/.exec(s);
  if (m && MONTHS.includes(m[2])) return `${m[2]} 20${m[1]}`;
  return s;
}

/** Sort key for "Aug 2023"-style rounds. */
const periodKey = (p: string) => {
  const m = /^([A-Za-z]{3}) (\d{4})$/.exec(p);
  return m ? Number(m[2]) * 12 + MONTHS.indexOf(m[1]) : Number(p) * 12 || 0;
};

/** "Estern Province" → "Eastern", "City of Kigali" → "Kigali". */
export function shortProvince(name: string): string {
  const s = str(name).replace(/^Estern\b/, 'Eastern').replace(/\s*Province$/i, '');
  return /kigali/i.test(s) ? 'Kigali' : s;
}

const isNational = (p: string) => /^rwanda$/i.test(p.trim());

export interface Labour {
  latest: { period: string; unemploymentRate: number; labourForce: number; participation: number | null } | null;
  rounds: { period: string; employed: number; unemployed: number; outside: number }[];
}

export function parseLabour(rows: Row[]): Labour {
  const rounds = new Map<string, { period: string; employed: number; unemployed: number; outside: number }>();
  const participation = new Map<string, number>();
  const rates: { period: string; unemploymentRate: number; labourForce: number }[] = [];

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
      rates.push({ period: normalisePeriod(r.date_unemployment), unemploymentRate: num(r.unemployment_rate) ?? 0, labourForce: num(r.labour_force) ?? 0 });
    }
  }

  const last = rates.sort((a, b) => periodKey(a.period) - periodKey(b.period)).at(-1);
  return {
    latest: last ? { ...last, participation: participation.get(last.period) ?? null } : null,
    rounds: [...rounds.values()].sort((a, b) => periodKey(a.period) - periodKey(b.period)),
  };
}

export interface Neet {
  latest: { period: string; rate: number; count: number; female: number; male: number } | null;
  byEducation: { level: string; pct: number }[];
  poverty: { youthBelowLine: number | null; youthExtreme: number | null; overallBelowLine: number | null; overallExtreme: number | null };
}

export function parseNeet(rows: Row[]): Neet {
  const rates = rows
    .filter((r) => has(r, 'youth_neet_percentage'))
    .map((r) => ({
      period: normalisePeriod(r.date_unemployment),
      rate: num(r.youth_neet_percentage) ?? 0,
      count: num(r.total_youth_neet) ?? 0,
      female: num(r.neet_female) ?? 0,
      male: num(r.neet_male) ?? 0,
    }))
    .sort((a, b) => periodKey(a.period) - periodKey(b.period));
  const latest = rates.at(-1) ?? null;

  const edu = rows.filter((r) => has(r, 'neet_education_level'));
  const eduRounds = [...new Set(edu.map((r) => normalisePeriod(r.neet_period_attainment)))].sort((a, b) => periodKey(a) - periodKey(b));
  const eduPeriod = eduRounds.at(-1);
  const byEducation = edu
    .filter((r) => normalisePeriod(r.neet_period_attainment) === eduPeriod)
    .map((r) => ({ level: str(r.neet_education_level), pct: num(r.neet_edu_percentage) ?? 0 }));

  const pov = (category: RegExp, status: RegExp) => {
    const r = rows.find((x) => category.test(str(x.pov_category)) && status.test(str(x.poverty_status)));
    return r ? num(r.percentage) : null;
  };
  return {
    latest,
    byEducation,
    poverty: {
      youthBelowLine: pov(/^youth/i, /below/i),
      youthExtreme: pov(/^youth/i, /extreme/i),
      overallBelowLine: pov(/^overall/i, /below/i),
      overallExtreme: pov(/^overall/i, /extreme/i),
    },
  };
}

export interface Education {
  national: { literacy: number; literacyBefore: number | null; technical: number | null; year: string; yearBefore: string | null } | null;
  byProvince: { province: string; literacy: number; literacyBefore: number | null; technical: number | null; technicalBefore: number | null }[];
  rates: { level: string; dropout: number; repetition: number; promotion: number }[];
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
        province: shortProvince(str(r.leteracy_province)),
        literacy: num(r.leteracy_percentage) ?? 0,
        literacyBefore: old ? num(old.leteracy_percentage) : null,
        technical: num(r.attended_technical_perc),
        technicalBefore: old ? num(old.attended_technical_perc) : null,
      };
    });

  const rates = rows
    .filter((r) => has(r, 'education_level') && has(r, 'dropout_rate'))
    .map((r) => {
      const level = /^overall$/i.test(str(r.education_level)) ? 'Overall' : str(r.education_level);
      return { level, dropout: num(r.dropout_rate) ?? 0, repetition: num(r.repetition_rate) ?? 0, promotion: num(r.promotion_rate) ?? 0 };
    })
    .sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level));

  return {
    national: natNow
      ? { literacy: num(natNow.leteracy_percentage) ?? 0, literacyBefore: natBefore ? num(natBefore.leteracy_percentage) : null, technical: num(natNow.attended_technical_perc), year: now, yearBefore: before }
      : null,
    byProvince,
    rates,
  };
}

export interface Ict {
  national: { computerLiteracy: number | null; computerLiteracyBefore: number | null; internetUse: number | null };
  byProvince: { province: string; now: number; before: number | null }[];
  internet: { area: string; pct: number }[];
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
    },
    byProvince: comp
      .filter((r) => str(r.year_eicv) === now && !isNational(str(r.province)))
      .map((r) => ({
        province: shortProvince(str(r.province)),
        now: num(r.computer_literacy_perc) ?? 0,
        before: num(pick(before, (p) => p === str(r.province))?.computer_literacy_perc),
      })),
    internet: net
      .filter((r) => !isNational(str(r.residential_areas)))
      .map((r) => ({ area: /urban/i.test(str(r.residential_areas)) ? 'Urban' : 'Rural', pct: num(r.internet_use_perc) ?? 0 })),
  };
}

export interface Economy {
  activities: { activity: string; share: number; male: number; female: number; urban: number; rural: number }[];
  employers: { sector: string; pct: number }[];
}

export function parseEconomy(rows: Row[]): Economy {
  return {
    activities: rows
      .filter((r) => has(r, 'economic_activity'))
      .map((r) => ({
        activity: str(r.economic_activity) === 'Service' ? 'Services' : str(r.economic_activity),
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
  };
}

export interface Population {
  before: number | null;
  now: number | null;
  female: number | null;
  male: number | null;
}

/** Youth totals from EICV5 (2018) and EICV7 (2025). */
export function parsePopulation(rows: Row[]): Population {
  const row = (label: string) => rows.find((r) => str(r.eicv).toUpperCase() === label);
  return {
    before: num(row('TOTAL YOUTH')?.eicv5_2018_),
    now: num(row('TOTAL YOUTH')?.eicv7_2025_),
    female: num(row('FEMALE')?.eicv7_2025_),
    male: num(row('MALE')?.eicv7_2025_),
  };
}
