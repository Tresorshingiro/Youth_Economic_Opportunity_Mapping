import { describe, expect, it } from 'vitest';
import { opportunitiesByDistrict, perThousand } from './districtIndicators';

describe('opportunitiesByDistrict', () => {
  it('sums the layers counted by default, leaving out Bralirwa and failed layers', () => {
    const m = opportunitiesByDistrict([
      { key: 'banks', status: 'ok', byDistrict: new Map([['12', 5], ['11', 2]]) },
      { key: 'markets', status: 'ok', byDistrict: new Map([['12', 3]]) },
      { key: 'bralirwa', status: 'ok', byDistrict: new Map([['12', 900]]) },
      { key: 'hotels', status: 'failed', byDistrict: new Map([['12', 40]]) },
    ]);
    expect(m).toEqual(new Map([['12', 8], ['11', 2]]));
  });
});

describe('perThousand', () => {
  it('scales to 1,000 youth', () => {
    expect(perThousand(30, 120_000)).toBeCloseTo(0.25);
    expect(perThousand(3, 0)).toBeNull();
  });
});
