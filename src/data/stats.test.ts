import { describe, expect, it } from 'vitest';
import { normalisePeriod, parseEconomy, parseEducation, parseIct, parseLabour, parseNeet, parsePopulation, shortProvince } from './stats';

// Rows exactly as the service returns them (blank columns omitted).
const LABOUR = [
  { labor_type: 'OUTSIDE LABOUR FORCE', labor_number: 1457674, labor_type_period: '23-Aug' },
  { labor_type: 'OUTSIDE LABOUR FORCE', labor_number: 1663097, labor_type_period: '22-Aug' },
  { labor_type: 'EMPLOYED', labor_number: 1637863, labor_type_period: '23-Aug' },
  { labor_type: 'EMPLOYED', labor_number: 1443623, labor_type_period: '22-Aug' },
  { labor_type: 'UNEMPLOYED', labor_number: 434706, labor_type_period: '23-Aug' },
  { labor_type: 'UNEMPLOYED', labor_number: 421159, labor_type_period: '22-Aug' },
  { labor_category: 'Labour Force', labor_cat_period: '23-Aug', labor_cat_percentage: 53.7 },
  { labor_category: 'Labour Force', labor_cat_period: '22-Aug', labor_cat_percentage: 53.8 },
  { unemployment_rate: 22.6, labour_force: 1864782, total_youth_population: 3527879, unemployed: 421159, date_unemployment: '22-Aug' },
  { unemployment_rate: 21, labour_force: 2072570, total_youth_population: 3530243, unemployed: 434706, date_unemployment: '23-Aug' },
];

const NEET = [
  { neet_female: 58.2, total_youth_population: 3527879, neet_male: 41.8, total_youth_neet: 1160448, date_unemployment: '22-Aug', youth_neet_percentage: 32.9 },
  { neet_female: 64.2, total_youth_population: 3530243, neet_male: 35.8, total_youth_neet: 1171713, date_unemployment: '23-Aug', youth_neet_percentage: 33.2 },
  { neet_edu_percentage: 40, neet_period_attainment: '22-Aug', neet_education_level: 'None' },
  { neet_edu_percentage: 35.4, neet_period_attainment: '23-Aug', neet_education_level: 'None' },
  { neet_edu_percentage: 40.5, neet_period_attainment: '23-Aug', neet_education_level: 'Primary' },
  { neet_edu_percentage: 11.2, neet_period_attainment: '23-Aug', neet_education_level: 'Upper Secondary ' },
  { pov_category: 'Youth poverty status', percentage: 29.6, poverty_period: '2025', poverty_status: 'Below poverty line (%)' },
  { pov_category: 'Youth poverty status', percentage: 11.3, poverty_period: 'EICV', poverty_status: 'In extreme poverty (%)' },
  { pov_category: 'Overall poverty status', percentage: 38.2, poverty_period: '0', poverty_status: 'Below poverty line (%)' },
  { pov_category: 'Overall poverty status', percentage: 16.3, poverty_period: '0', poverty_status: 'In extreme poverty line (%)' },
];

const EDUCATION = [
  { dropout_rate: 4.8, edu_year: '2025', promotion_rate: 89, education_level: 'Upper Secondary', repetition_rate: 6.2 },
  { dropout_rate: 5.2, promotion_rate: 65.1, education_level: 'Primary', repetition_rate: 29.7 },
  { dropout_rate: 4.7, promotion_rate: 76.2, education_level: 'OverAll', repetition_rate: 19.1 },
  { hl_gender: 'male', hl_learner: 12774, hl_year: '2015/16', hl_perc_learn: 54 },
  { leteracy_percentage: 84.9, attended_technical_perc: 2.4, leteracy_year: '2018', leteracy_province: 'Northern Province' },
  { leteracy_percentage: 84.6, attended_technical_perc: 3.1, leteracy_year: '2018', leteracy_province: 'Rwanda' },
  { leteracy_percentage: 89, attended_technical_perc: 3.8, leteracy_year: '2025', leteracy_province: 'Northern Province' },
  { leteracy_percentage: 87.7, attended_technical_perc: 5.1, leteracy_year: '2025', leteracy_province: 'Rwanda' },
];

const ICT = [
  { computer_literacy_perc: 11, province: 'Northern Province', year_eicv: '2018' },
  { computer_literacy_perc: 13.1, province: 'Rwanda', year_eicv: '2018' },
  { computer_literacy_perc: 12.9, province: 'Northern Province', year_eicv: '2025' },
  { computer_literacy_perc: 18.2, province: 'Rwanda', year_eicv: '2025' },
  { internet_use_perc: 48.6, internet_year: '2025', residential_areas: 'URBAN AREAS' },
  { internet_use_perc: 18, internet_year: '2025', residential_areas: 'Rural Areas' },
  { internet_use_perc: 28.1, internet_year: '2025', residential_areas: 'Rwanda' },
];

const ECONOMY = [
  { worker_female: 61.1, economy_percentage: 53.3, work_male: 45.5, eco_period: 'EICV7', worker_urban: 16.1, worker_rural: 69.1, economic_activity: 'Agriculture' },
  { worker_female: 7.9, economy_percentage: 13.3, work_male: 18.8, eco_period: 'EICV7', worker_urban: 19.1, worker_rural: 10.8, economic_activity: 'Industry' },
  { worker_female: 31.1, economy_percentage: 33.4, work_male: 35.5, eco_period: 'EICV7', worker_urban: 64.8, worker_rural: 20.1, economic_activity: 'Service' },
  {},
  { eco_sec_period: 'EICV7', eco_porportion_workers: 3.4, sector: 'Public Sector ' },
  { eco_sec_period: 'EICV7', eco_porportion_workers: 89.3, sector: 'Private Sector' },
  { eco_sec_period: 'EICV7', eco_porportion_workers: 7.3, sector: 'Domestic Workers' },
];

const POPULATION = [
  { eicv5_2018_: 3165876, eicv: 'TOTAL YOUTH', eicv7_2025_: 3644681, age: '16-20', age_percentage: 43, province: 'City of Kigali', province_percentage: 33.3 },
  { eicv5_2018_: 1513418, eicv: 'MALE', eicv7_2025_: 1742116 },
  { eicv5_2018_: 1652458, eicv: 'FEMALE', eicv7_2025_: 1902565 },
];

describe('normalisePeriod', () => {
  it('repairs spreadsheet-mangled survey rounds', () => {
    expect(normalisePeriod('23-Aug')).toBe('Aug 2023');
    expect(normalisePeriod('24-May')).toBe('May 2024');
    expect(normalisePeriod('2025')).toBe('2025');
  });
});

describe('shortProvince', () => {
  it('drops "Province", fixes the source-data typo and shortens Kigali', () => {
    expect(shortProvince('Estern Province')).toBe('Eastern');
    expect(shortProvince('City of Kigali')).toBe('Kigali');
    expect(shortProvince('Northern')).toBe('Northern');
  });
});

describe('parseLabour', () => {
  it('reads the latest unemployment rate and the status counts per round, oldest first', () => {
    const l = parseLabour(LABOUR);
    expect(l.latest).toEqual({ period: 'Aug 2023', unemploymentRate: 21, labourForce: 2072570, participation: 53.7 });
    expect(l.rounds.map((r) => r.period)).toEqual(['Aug 2022', 'Aug 2023']);
    expect(l.rounds[1]).toMatchObject({ employed: 1637863, unemployed: 434706, outside: 1457674 });
  });
});

describe('parseNeet', () => {
  it('reads the NEET rate, the sex split, attainment for the latest round and poverty', () => {
    const n = parseNeet(NEET);
    expect(n.latest).toEqual({ period: 'Aug 2023', rate: 33.2, count: 1171713, female: 64.2, male: 35.8 });
    expect(n.byEducation).toEqual([{ level: 'None', pct: 35.4 }, { level: 'Primary', pct: 40.5 }, { level: 'Upper Secondary', pct: 11.2 }]);
    expect(n.poverty).toEqual({ youthBelowLine: 29.6, youthExtreme: 11.3, overallBelowLine: 38.2, overallExtreme: 16.3 });
  });
});

describe('parseEducation', () => {
  it('reads literacy and TVET by province for both rounds, and school rates by level', () => {
    const e = parseEducation(EDUCATION);
    expect(e.national).toEqual({ literacy: 87.7, literacyBefore: 84.6, technical: 5.1, year: '2025', yearBefore: '2018' });
    expect(e.byProvince).toEqual([{ province: 'Northern', literacy: 89, literacyBefore: 84.9, technical: 3.8, technicalBefore: 2.4 }]);
    expect(e.rates.map((r) => r.level)).toEqual(['Primary', 'Upper Secondary', 'Overall']);
  });
});

describe('parseIct', () => {
  it('reads computer literacy by province and internet use by area', () => {
    const i = parseIct(ICT);
    expect(i.national).toEqual({ computerLiteracy: 18.2, computerLiteracyBefore: 13.1, internetUse: 28.1 });
    expect(i.byProvince).toEqual([{ province: 'Northern', now: 12.9, before: 11 }]);
    expect(i.internet).toEqual([{ area: 'Urban', pct: 48.6 }, { area: 'Rural', pct: 18 }]);
  });
});

describe('parseEconomy', () => {
  it('reads the activity mix and the employer sectors', () => {
    const e = parseEconomy(ECONOMY);
    expect(e.activities[0]).toEqual({ activity: 'Agriculture', share: 53.3, male: 45.5, female: 61.1, urban: 16.1, rural: 69.1 });
    expect(e.employers).toEqual([{ sector: 'Private Sector', pct: 89.3 }, { sector: 'Domestic Workers', pct: 7.3 }, { sector: 'Public Sector', pct: 3.4 }]);
  });
});

describe('parsePopulation', () => {
  it('reads youth totals for both survey rounds', () => {
    expect(parsePopulation(POPULATION)).toEqual({ before: 3165876, now: 3644681, female: 1902565, male: 1742116 });
  });
});
