import { describe, expect, it } from 'vitest';
import { densityBreaks, densityClasses, densityValues, fmtDensity, roundNice } from './density';

const districts = [
  { id: '11', name: 'Nyarugenge', total: 100_000 },
  { id: '21', name: 'Nyanza', total: 50_000 },
  { id: '37', name: 'Nyamasheke', total: 0 },
];

describe('densityValues', () => {
  it('rates opportunities per 10,000 youth, so a big district is not dark just for its size', () => {
    const v = densityValues(new Map([['11', 500], ['21', 400]]), districts, 'perYouth');
    expect(v.get('11')!.value).toBe(50);
    expect(v.get('21')!.value).toBe(80);
    expect(v.get('37')!.value).toBe(0); // no youth figure: nothing to divide by
  });

  it('keeps raw totals on request', () => {
    expect(densityValues(new Map([['11', 500]]), districts, 'total').get('11')!.value).toBe(500);
  });
});

describe('densityBreaks', () => {
  it('rounds edges and never repeats one, whatever the ties', () => {
    const b = densityBreaks([0, 0, 0, 3, 3, 3, 3, 3, 3, 47.3, 120, 1234]);
    expect(new Set(b).size).toBe(b.length);
    expect(b.every((x) => x > 3 && x < 1234)).toBe(true);
    expect(roundNice(1234)).toBe(1200);
    expect(roundNice(47.3)).toBe(47);
  });

  it('has no edges when fewer than two districts have anything', () => {
    expect(densityBreaks([0, 0, 5])).toEqual([]);
  });
});

describe('densityClasses', () => {
  it('labels classes without overlaps', () => {
    expect(densityClasses([10, 50], 200, String).map((c) => c.label)).toEqual(['Under 10', '10 – 50', '50 and over']);
    expect(densityClasses([], 7, String).map((c) => c.label)).toEqual(['Up to 7']);
    expect(densityClasses([], 0, String)).toEqual([]);
  });

  it('formats small rates with a decimal', () => {
    expect(fmtDensity(2.345)).toBe('2.3');
    expect(fmtDensity(1234.4)).toBe('1,234');
  });
});
