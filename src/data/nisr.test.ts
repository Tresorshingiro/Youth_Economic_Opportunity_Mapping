import { describe, expect, it } from 'vitest';
import { isShifted, parseNisr } from './nisr';

/** Nyarugenge as published (Dec 2026): every value from population_2022 on sits one column left of its heading. */
const shifted = {
  district: 'Nyarugenge', district_code: 11, province: 'Kigali City', province_code: 1,
  population_2022: 3, share_of_national_population_20: 13.24, youth_unemployment_rate_2025__: 62.38,
  youth_employment_to_population_: 71.9, youth_labour_force_participatio: 19.42, youth_not_in_employment_educati: 17.51,
  share_no_education_completed_20: 30.5, share_primary_completed_2025__: 22.34, share_lower_secondary_completed: 23.04,
  share_upper_secondary_completed: 6.62, share_university_completed_2025: null,
  persons_no_education_completed_: 25560, persons_primary_completed_2025: 44525, persons_lower_secondary_complet: 32621,
  persons_upper_secondary_complet: 33632, persons_university_completed_20: 9658, persons_total_in_education_tabl: 145996,
};

/** The same row once the table is fixed. */
const fixed = {
  ...shifted,
  population_2022: 433_000, share_of_national_population_20: 3, youth_unemployment_rate_2025__: 13.24,
  youth_employment_to_population_: 62.38, youth_labour_force_participatio: 71.9, youth_not_in_employment_educati: 19.42,
  share_no_education_completed_20: 17.51,
};

describe('parseNisr', () => {
  it('reads the shifted table by the right columns: NEET matches the LFS table (19.4)', () => {
    expect(isShifted(shifted)).toBe(true);
    const n = parseNisr([shifted]).get('11')!;
    expect(n).toMatchObject({ populationShare: 3, unemployment: 13.24, employment: 62.38, participation: 71.9, neet: 19.42 });
    // Employment can never exceed participation: a misread shift would break this.
    expect(n.employment!).toBeLessThan(n.participation!);
  });

  it('reads a fixed table as it is, to the same figures', () => {
    expect(isShifted(fixed)).toBe(false);
    expect(parseNisr([fixed]).get('11')).toEqual(parseNisr([shifted]).get('11'));
  });

  it('counts education from the persons_* columns, which add up to the table total', () => {
    const e = parseNisr([shifted]).get('11')!.education;
    expect(e).toEqual({ none: 25560, primary: 44525, lower: 32621, upper: 33632, university: 9658, total: 145996 });
  });

  it('keys rows by the two-digit district code and skips others', () => {
    const m = parseNisr([{ ...shifted, district_code: 22, youth_labour_force_participatio: 35.49 }, { ...shifted, district_code: null }]);
    expect([...m.keys()]).toEqual(['22']);
    expect(m.get('22')!.neet).toBe(35.49);
  });
});
