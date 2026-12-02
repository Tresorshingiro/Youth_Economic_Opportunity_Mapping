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
