import { describe, expect, it } from 'vitest';
import { SMALLINT_MAX, neetCount, classBreaks, classify, parseDistricts, provinceForSelection, summarize , equalIntervals, groupCount, groupLabel, spreadRamp } from './youth';

// Nyarugenge and Gasabo are real rows from youth_district_population; Huye is a consistent fixture.
const ROWS = [
  {
    district_id: '11', district: 'Nyarugenge', province: 'City of Kigali', total_youth_number: 126224,
    f16_20_pop: 41552, f21_25_pop: 44688, f26_30_pop: 39984,
    male_16_20: 20319, female_16_20: 21233, male_21_25: 20646, female_21_25: 24042, male_26_30: 18713, female_26_30: 21271,
    male: 59678, female: 66546, youth_percentage: 32.2,
  },
  {
    district_id: '12', district: 'Gasabo', province: 'City of Kigali', total_youth_number: 312340,
    f16_20_pop: 111550, f21_25_pop: 111550, f26_30_pop: 89240,
    male_16_20: 54548, female_16_20: 57002, male_21_25: 51536, female_21_25: 60014, male_26_30: 41764, female_26_30: 47476,
    male: 147848, female: 164492, youth_percentage: 32.2,
  },
  {
    district_id: '24', district: 'Huye', province: 'Southern Province', total_youth_number: 120000,
    f16_20_pop: 50000, f21_25_pop: 40000, f26_30_pop: 30000,
    male_16_20: 24000, female_16_20: 26000, male_21_25: 19000, female_21_25: 21000, male_26_30: 14000, female_26_30: 16000,
    male: 57000, female: 63000, youth_percentage: 29.1,
  },
];

describe('parseDistricts', () => {
  const [, gasabo] = parseDistricts(ROWS);
  it('reads totals, age groups and sex', () => {
    expect(gasabo).toMatchObject({ id: '12', name: 'Gasabo', province: 'City of Kigali', total: 312340, female: 164492, male: 147848, youthPct: 32.2 });
    expect(gasabo.age).toEqual({ a16_20: 111550, a21_25: 111550, a26_30: 89240 });
    expect(gasabo.sexByAge).toEqual({ male: [54548, 51536, 41764], female: [57002, 60014, 47476] });
  });
  it('treats missing numbers as zero', () => {
    const [d] = parseDistricts([{ district_id: '99', district: 'X', province: 'Y' }]);
    expect(d.total).toBe(0);
    expect(d.age.a16_20).toBe(0);
  });
});

describe('summarize', () => {
  const all = parseDistricts(ROWS);

  it('sums every district when nothing is selected', () => {
    const s = summarize(all, null);
    expect(s.total).toBe(126224 + 312340 + 120000);
    expect(s.female).toBe(66546 + 164492 + 63000);
    expect(s.largest.name).toBe('Gasabo');
    expect(s.byAge).toEqual([41552 + 111550 + 50000, 44688 + 111550 + 40000, 39984 + 89240 + 30000]);
  });

  it('narrows to the selected district', () => {
    const s = summarize(all, '12');
    expect(s.total).toBe(312340);
    expect(s.sexByAge.female).toEqual([57002, 60014, 47476]);
  });

  it('groups by province, largest first', () => {
    expect(summarize(all, null).byProvince).toEqual([
      { name: 'City of Kigali', total: 438564 },
      { name: 'Southern Province', total: 120000 },
    ]);
  });

  it('falls back to all districts for an unknown selection', () => {
    expect(summarize(all, '77').total).toBe(558564);
  });
});

describe('provinceForSelection (review #7)', () => {
  const all = parseDistricts(ROWS);
  it('keeps the province when the district is inside it', () => {
    expect(provinceForSelection('City of Kigali', '12', all)).toBe('City of Kigali');
  });
  it('widens to all provinces when the district lies outside the chosen province', () => {
    expect(provinceForSelection('Southern Province', '12', all)).toBe('all');
  });
  it('leaves the province alone when nothing is selected', () => {
    expect(provinceForSelection('Southern Province', null, all)).toBe('Southern Province');
  });
});

describe('classBreaks / classify', () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const breaks = classBreaks(values);
  it('returns k-1 ascending inner breaks', () => {
    expect(breaks).toHaveLength(4);
    expect([...breaks].sort((a, b) => a - b)).toEqual(breaks);
  });
  it('puts the minimum in class 0 and the maximum in class 4', () => {
    expect(classify(1, breaks)).toBe(0);
    expect(classify(10, breaks)).toBe(4);
  });
  it('handles an empty list', () => expect(classBreaks([])).toEqual([]));
});

describe('parseDistricts province names', () => {
  it('fixes the "Estern Province" typo in the source data', () => {
    const [d] = parseDistricts([{ district_id: '51', district: 'Rwamagana', province: 'Estern Province' }]);
    expect(d.province).toBe('Eastern Province');
  });
});
describe('equalIntervals', () => {
  it('splits the range into equal, rounded steps', () => {
    expect(equalIntervals([31_000, 58_000, 72_000, 139_000])).toEqual([25_000, 50_000, 75_000, 100_000, 125_000, 150_000]);
    const e = equalIntervals([17.5, 22, 35.5]);
    const steps = e.slice(1).map((v, i) => Math.round((v - e[i]) * 100) / 100);
    expect(new Set(steps).size).toBe(1);
    expect(e[0]).toBeLessThanOrEqual(17.5);
    expect(e[e.length - 1]).toBeGreaterThanOrEqual(35.5);
    expect(e.length - 1).toBeLessThanOrEqual(5);
  });

  it('copes with a single value', () => {
    expect(equalIntervals([5, 5])).toEqual([5, 6]);
  });
});

describe('spreadRamp', () => {
  it('keeps light and dark ends when fewer classes than colours', () => {
    expect(spreadRamp(['a', 'b', 'c', 'd', 'e'], 3)).toEqual(['a', 'c', 'e']);
    expect(spreadRamp(['a', 'b', 'c', 'd', 'e'], 5)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

describe('groupCount', () => {
  const d = {
    id: '11', name: 'X', province: 'P', total: 100, male: 45, female: 55, youthPct: 30,
    age: { a16_20: 40, a21_25: 35, a26_30: 25 },
    sexByAge: { male: [18, 15, 12] as [number, number, number], female: [22, 20, 13] as [number, number, number] },
  };
  it('counts one age group and/or sex', () => {
    expect(groupCount(d)).toBe(100);
    expect(groupCount(d, 'all', 'female')).toBe(55);
    expect(groupCount(d, 1)).toBe(35);
    expect(groupCount(d, 2, 'male')).toBe(12);
    expect(groupLabel(1, 'female')).toBe('Young women (21–25)');
  });
});

describe('NEET by sex from the youth layer', () => {
  it('reads the female and male NEET counts with the rate', () => {
    const [d] = parseDistricts([{ district_id: '11', district: 'Nyarugenge', province: 'City of Kigali', female: 66546, male: 59678, neet: 19.4, female_neet_pop: 12910, male_neet_pop: 11578 }]);
    expect(d.neet).toEqual({ rate: 19.4, female: 12910, male: 11578 });
  });

  it('works out again a count cut off at the field limit (Gasabo women: 32,767)', () => {
    const [d] = parseDistricts([{ district_id: '12', district: 'Gasabo', province: 'City of Kigali', female: 164492, male: 147848, neet: 21.3, female_neet_pop: SMALLINT_MAX, male_neet_pop: 31492 }]);
    expect(d.neet).toEqual({ rate: 21.3, female: 35037, male: 31492 });
    expect(neetCount(1200, 10000, 12)).toBe(1200);
  });

  it('has no NEET figures when the layer leaves them empty', () => {
    const [d] = parseDistricts([{ district_id: '99', district: 'X', province: 'Y', female: 10, male: 10 }]);
    expect(d.neet).toBeNull();
  });
});
