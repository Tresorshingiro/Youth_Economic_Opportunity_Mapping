import { describe, expect, it } from 'vitest';
import { neetBySex, neetGroupRate, normalisePeriod, parseNeetGroups, parseEconomy, parseEducation, parseIct, parseLabour, parseNeet, parsePopulation, shortProvince } from './stats';

// Rows as published in the MOYA HUB statistics tables (Dec 2026): each row fills only its own dataset's columns.
describe('normalisePeriod / shortProvince', () => {
  it('turns spreadsheet dates back into survey rounds', () => {
    expect(normalisePeriod('23-Aug')).toBe('Aug 2023');
    expect(normalisePeriod('24-May')).toBe('May 2024');
    expect(normalisePeriod('2025')).toBe('2025');
  });
  it('shortens and fixes province names', () => {
    expect(shortProvince('Estern Province')).toBe('Eastern');
    expect(shortProvince('City of Kigali')).toBe('Kigali');
    expect(shortProvince('East')).toBe('Eastern');
    expect(shortProvince('Northern Province')).toBe('Northern');
  });
});

describe('parsePopulation', () => {
  it('reads both survey rounds and the age groups', () => {
    const p = parsePopulation([
      { eicv: 'TOTAL YOUTH', eicv5_2018_: 3165876, eicv7_2025_: 3644681, age: '16-20', age_percentage: 43, age_male: 48.9, age_frmale: 51.1, province: 'City of Kigali', province_percentage: 33.3 },
      { eicv: 'MALE', eicv5_2018_: 1513418, eicv7_2025_: 1742116, age: '21-25', age_percentage: 31 },
      { eicv: 'FEMALE', eicv5_2018_: 1652458, eicv7_2025_: 1902565, age: '26-30', age_percentage: 26 },
      { province: 'Northern', province_percentage: 26.2 },
    ]);
    expect(p.rounds[1]).toEqual({ label: 'EICV7', year: '2025', total: 3644681, male: 1742116, female: 1902565 });
    expect(p.byAge.map((a) => a.age)).toEqual(['16-20', '21-25', '26-30']);
    expect(p.byProvince[0]).toEqual({ province: 'Kigali', pct: 33.3 });
  });
});

describe('parseLabour', () => {
  const rows = [
    { labor_type: 'EMPLOYED', labor_number: 1637863, labor_type_period: '23-Aug' },
    { labor_type: 'EMPLOYED', labor_number: 1443623, labor_type_period: '22-Aug' },
    { labor_type: 'UNEMPLOYED', labor_number: 434706, labor_type_period: '23-Aug' },
    { labor_type: 'OUTSIDE LABOUR FORCE', labor_number: 1457674, labor_type_period: '23-Aug' },
    { labor_category: 'Labour Force', labor_cat_period: '23-Aug', labor_cat_percentage: 53.7 },
    { residential_area: 'Urban', labor_period: '24-May', labour_emply_percentage: 35.1, labor_area_type: 'Employed' },
    { residential_area: 'Rural', labor_period: '24-May', labour_emply_percentage: 64.9, labor_area_type: 'Employed' },
    { unemployment_rate: 22.6, labour_force: 1864782, total_youth_population: 3527879, unemployed: 421159, date_unemployment: '22-Aug' },
    { unemployment_rate: 21, labour_force: 2072570, total_youth_population: 3530243, unemployed: 434706, date_unemployment: '23-Aug' },
  ];
  it('takes the latest round with its participation and the round before', () => {
    const l = parseLabour(rows);
    expect(l.latest).toMatchObject({ period: 'Aug 2023', unemploymentRate: 21, participation: 53.7, unemployed: 434706 });
    expect(l.previous).toEqual({ period: 'Aug 2022', unemploymentRate: 22.6 });
    expect(l.rounds.map((r) => r.period)).toEqual(['Aug 2022', 'Aug 2023']);
    expect(l.rounds[1]).toEqual({ period: 'Aug 2023', employed: 1637863, unemployed: 434706, outside: 1457674 });
  });
  it('pairs urban and rural shares per status', () => {
    expect(parseLabour(rows).byArea).toEqual([{ period: 'May 2024', status: 'Employed', urban: 35.1, rural: 64.9 }]);
  });
});

describe('parseEconomy', () => {
  it('reads branches and employers, ignoring empty rows', () => {
    const e = parseEconomy([
      { economic_activity: 'Agriculture', economy_percentage: 53.3, eco_period: 'EICV7', work_male: 45.5, worker_female: 61.1, worker_urban: 16.1, worker_rural: 69.1 },
      { economic_activity: 'Service', economy_percentage: 33.4, work_male: 35.5, worker_female: 31.1, worker_urban: 64.8, worker_rural: 20.1 },
      {},
      { sector: 'Public Sector ', eco_porportion_workers: 3.4 },
      { sector: 'Private Sector', eco_porportion_workers: 89.3 },
    ]);
    expect(e.activities.map((a) => a.activity)).toEqual(['Agriculture', 'Services']);
    expect(e.employers).toEqual([{ sector: 'Private Sector', pct: 89.3 }, { sector: 'Public Sector', pct: 3.4 }]);
    expect(e.period).toBe('EICV7');
  });
});

describe('parseEducation', () => {
  it('compares provinces across rounds, orders levels and pairs graduates by sex', () => {
    const e = parseEducation([
      { dropout_rate: 4.7, promotion_rate: 76.2, education_level: 'OverAll', repetition_rate: 19.1 },
      { dropout_rate: 5.2, edu_year: '2025', promotion_rate: 65.1, education_level: 'Primary', repetition_rate: 29.7 },
      { hl_gender: 'male', hl_learner: 14520, hl_year: '2022/23' },
      { hl_gender: 'female', hl_learner: 11654, hl_year: '2022/23', leteracy_year: 'EICV' },
      { leteracy_percentage: 84.6, attended_technical_perc: 3.1, leteracy_year: '2018', leteracy_province: 'Rwanda' },
      { leteracy_percentage: 91.4, attended_technical_perc: 4, leteracy_year: '2018', leteracy_province: 'City of Kigali' },
      { leteracy_percentage: 87.7, attended_technical_perc: 5.1, leteracy_year: '2025', leteracy_province: 'Rwanda' },
      { leteracy_percentage: 94.1, attended_technical_perc: 6.5, leteracy_year: '2025', leteracy_province: 'City of Kigali' },
    ]);
    expect(e.national).toMatchObject({ literacy: 87.7, literacyBefore: 84.6, technical: 5.1, technicalBefore: 3.1, year: '2025', yearBefore: '2018' });
    expect(e.byProvince).toEqual([{ province: 'Kigali', literacy: 94.1, literacyBefore: 91.4, technical: 6.5, technicalBefore: 4 }]);
    expect(e.rates.map((r) => r.level)).toEqual(['Primary', 'Overall']);
    expect(e.ratesYear).toBe('2025');
    expect(e.graduates).toEqual([{ year: '2022/23', male: 14520, female: 11654 }]);
  });
});

describe('parseNeet', () => {
  it('reads rounds, education per round and poverty', () => {
    const n = parseNeet([
      { neet_female: 64.2, total_youth_population: 3530243, neet_male: 35.8, total_youth_neet: 1171713, date_unemployment: '23-Aug', youth_neet_percentage: 33.2 },
      { neet_female: 58.2, total_youth_population: 3527879, neet_male: 41.8, total_youth_neet: 1160448, date_unemployment: '22-Aug', youth_neet_percentage: 32.9 },
      { neet_edu_percentage: 35.4, neet_period_attainment: '23-Aug', neet_education_level: 'None' },
      { neet_edu_percentage: 40, neet_period_attainment: '22-Aug', neet_education_level: 'None' },
      { pov_category: 'Youth poverty status', percentage: 29.6, poverty_status: 'Below poverty line (%)' },
      { pov_category: 'Overall poverty status', percentage: 16.3, poverty_status: 'In extreme poverty line (%)' },
    ]);
    expect(n.rounds.map((r) => r.period)).toEqual(['Aug 2022', 'Aug 2023']);
    expect(n.byEducation.map((r) => r.period)).toEqual(['Aug 2022', 'Aug 2023']);
    expect(n.poverty).toEqual({ youthBelowLine: 29.6, youthExtreme: null, overallBelowLine: null, overallExtreme: 16.3 });
  });
  it('splits NEET youth by sex from the shares, adding up to the total', () => {
    const s = neetBySex({ period: 'Aug 2023', rate: 33.2, count: 1171713, population: 0, female: 64.2, male: 35.8 });
    expect(s.female + s.male).toBe(1171713);
    expect(s.female).toBe(752240);
  });
});

describe('parseIct', () => {
  it('reads computer literacy by province and internet use by area', () => {
    const i = parseIct([
      { computer_literacy_perc: 13.1, province: 'Rwanda', year_eicv: '2018' },
      { computer_literacy_perc: 26.9, province: 'City of Kigali', year_eicv: '2018' },
      { computer_literacy_perc: 36.1, province: 'City of Kigali', year_eicv: '2025' },
      { computer_literacy_perc: 18.2, province: 'Rwanda', year_eicv: '2025' },
      { internet_use_perc: 28.1, internet_year: '2025', residential_areas: 'Rwanda' },
      { internet_use_perc: 48.6, internet_year: '2025', residential_areas: 'URBAN AREAS' },
      { internet_use_perc: 18, internet_year: '2025', residential_areas: 'Rural Areas' },
    ]);
    expect(i.national).toEqual({ computerLiteracy: 18.2, computerLiteracyBefore: 13.1, internetUse: 28.1, year: '2025', yearBefore: '2018' });
    expect(i.byProvince).toEqual([{ province: 'Kigali', now: 36.1, before: 26.9 }]);
    expect(i.internet.map((r) => r.area)).toEqual(['Urban', 'Rural', 'Rwanda']);
  });
});

describe('parseNeetGroups (neet_stats_categories)', () => {
  // The table's rows as GeoHub returns them, out of order.
  const rows = [
    { objectid: 9, no_: 9, category: 'By subsistence agriculture', grouping: 'Did not participate in subsistence agriculture', neet_rate_2025: 18.52302196 },
    { objectid: 1, no_: 1, category: 'By sex', grouping: 'Male', neet_rate_2025: 18.34013435 },
    { objectid: 2, no_: 2, category: 'By sex', grouping: 'Female', neet_rate_2025: 30.49288819 },
    { objectid: 6, no_: 6, category: 'By education', grouping: 'Upper secondary', neet_rate_2025: 27.41674491 },
    { objectid: 8, no_: 8, category: 'By subsistence agriculture', grouping: 'Participated in subsistence agriculture', neet_rate_2025: 36.84964656 },
    { objectid: 10, no_: 10, category: '', grouping: '', neet_rate_2025: null },
  ];

  it('keeps the table order, names each block and shortens the farming rows', () => {
    expect(parseNeetGroups(rows).map((g) => [g.category, g.group])).toEqual([
      ['Sex', 'Male'], ['Sex', 'Female'], ['Education', 'Upper secondary'],
      ['Subsistence agriculture', 'Took part'], ['Subsistence agriculture', 'Did not take part'],
    ]);
  });

  it('finds a group\'s rate, young women apart from young men', () => {
    const g = parseNeetGroups(rows);
    expect(neetGroupRate(g, /^sex/i, /^(female|women)/i)).toBeCloseTo(30.49, 2);
    expect(neetGroupRate(g, /^sex/i, /^(male|men)/i)).toBeCloseTo(18.34, 2);
    expect(neetGroupRate(null, /^sex/i, /^male/i)).toBeNull();
  });
});
