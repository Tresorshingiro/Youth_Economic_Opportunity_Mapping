import { describe, expect, it } from 'vitest';
import { labourByDistrict, neetRank } from './labour';

const districts = [{ id: '11', name: 'Nyarugenge' }, { id: '22', name: 'Gisagara' }, { id: '43', name: 'Nyabihu' }];
const rows = [
  { district: 'Gisagara', year: 2025, neet_rate_youth__not_in_employm: 35.5, lu1_unemployment_rate____: 12.3, labour_force_participation_rate: 58.8, median_monthly_earnings_at_main: 26000 },
  { district: 'NYARUGENGE', year: 2025, neet_rate_youth__not_in_employm: 19.4, lu1_unemployment_rate____: 12.4, labour_force_participation_rate: 75, median_monthly_earnings_at_main: 80000 },
  { district: 'Nyabihu District', year: 2025, neet_rate_youth__not_in_employm: 17.5, lu1_unemployment_rate____: null, labour_force_participation_rate: '', median_monthly_earnings_at_main: 39000 },
  { district: 'Atlantis', year: 2025, neet_rate_youth__not_in_employm: 99 },
];

describe('labourByDistrict', () => {
  const m = labourByDistrict(rows, districts);

  it('joins the table to our districts by name, whatever the case or suffix', () => {
    expect([...m.keys()].sort()).toEqual(['11', '22', '43']);
    expect(m.get('22')).toEqual({ year: 2025, neet: 35.5, unemployment: 12.3, participation: 58.8, earnings: 26000 });
  });

  it('keeps missing values missing rather than zero', () => {
    expect(m.get('43')!.unemployment).toBeNull();
    expect(m.get('43')!.participation).toBeNull();
  });

  it('ranks NEET rates, highest first', () => {
    expect(neetRank('22', m, ['11', '22', '43'])).toBe(1);
    expect(neetRank('43', m, ['11', '22', '43'])).toBe(3);
    expect(neetRank('99', m, ['11', '22', '43'])).toBeNull();
  });
});

describe('labourByDistrict with the NEET table (neet_district_2025)', () => {
  const districts = [{ id: '11', name: 'Nyarugenge' }, { id: '12', name: 'Gasabo' }, { id: '51', name: 'Rwamagana' }];
  const labourRows = [
    { district: 'Nyarugenge', year: 2025, neet_rate_youth__not_in_employm: 99, lu1_unemployment_rate____: 15 },
    { district: 'Gasabo', year: 2025, neet_rate_youth__not_in_employm: 21.3, lu1_unemployment_rate____: 14 },
  ];
  const neetRows = [
    { province: 'Kigali City', district: 'Nyarugenge', neet_rate2025: 19.4 },
    { province: 'Eastern Province', district: 'Rwamagana', neet_rate2025: 22.5 },
    { province: 'Kigali City', district: 'Gasabo', neet_rate2025: null },
  ];

  it('takes the NEET rate from the NEET table, keeping the labour figures', () => {
    const m = labourByDistrict(labourRows, districts, neetRows);
    expect(m.get('11')).toMatchObject({ neet: 19.4, unemployment: 15 });
  });

  it('adds districts only the NEET table has, and keeps the labour rate where the NEET table has none', () => {
    const m = labourByDistrict(labourRows, districts, neetRows);
    expect(m.get('51')).toMatchObject({ neet: 22.5, unemployment: null, year: 2025 });
    expect(m.get('12')?.neet).toBe(21.3);
  });

  it('works on the NEET table alone (the labour table failed)', () => {
    expect(labourByDistrict([], districts, neetRows).get('11')?.neet).toBe(19.4);
  });
});
