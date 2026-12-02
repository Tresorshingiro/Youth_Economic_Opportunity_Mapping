import { describe, expect, it } from 'vitest';
import { categoryCounts, coverage, districtRates, gapMatrix, mostLacking, nationalRate, sitesToNational } from './gaps';
import type { LayerStats } from './economy';

const D = [
  { id: '11', name: 'Nyarugenge', province: 'Kigali', total: 100_000 },
  { id: '12', name: 'Gasabo', province: 'Kigali', total: 300_000 },
  { id: '22', name: 'Gisagara', province: 'Southern', total: 100_000 },
  { id: '99', name: 'Empty', province: 'Nowhere', total: 0 },
];
const s = (key: string, entries: [string, number][], status: 'ok' | 'failed' = 'ok'): LayerStats => ({ key, status, byDistrict: new Map(entries) });

describe('categoryCounts', () => {
  it('sums the ok layers of one category, leaving out Bralirwa, failed and hidden layers', () => {
    const stats = [
      s('fda-industries', [['12', 10], ['11', 2]]),
      s('bralirwa', [['12', 900]]),
      s('industrial-parks', [['12', 1]], 'failed'),
      s('banks', [['12', 7]]),
    ];
    expect(categoryCounts(stats, 'industry')).toEqual(new Map([['12', 10], ['11', 2]]));
    expect(categoryCounts(stats, 'all')).toEqual(new Map([['12', 17], ['11', 2]]));
    expect(categoryCounts(stats, 'industry', new Set(['fda-industries']))).toEqual(new Map());
  });
});

describe('rates', () => {
  const counts = new Map([['11', 20], ['12', 30], ['22', 0]]);

  it('works out the national rate over every district with youth', () => {
    // 50 sites for 500,000 youth = 1 per 10,000.
    expect(nationalRate(counts, D)).toBe(1);
    expect(nationalRate(new Map(), [])).toBeNull();
  });

  it('gives each district its rate and its ratio to Rwanda, best first, no rate without youth', () => {
    const rows = districtRates(counts, D, 1);
    expect(rows.map((r) => [r.id, r.rate, r.ratio])).toEqual([['11', 2, 2], ['12', 1, 1], ['22', 0, 0], ['99', null, null]]);
    expect(rows[3].count).toBe(0);
  });

  it('counts the sites a district needs to reach the national rate', () => {
    const [, , gisagara] = districtRates(counts, D, 1);
    expect(sitesToNational(gisagara, 1)).toBe(10);
    expect(sitesToNational(districtRates(counts, D, 1)[0], 1)).toBe(0);
    expect(sitesToNational(gisagara, null)).toBe(0);
  });
});

describe('gap matrix and most lacking districts', () => {
  const stats = [
    s('banks', [['11', 20], ['12', 30], ['22', 4]]),
    // Coffee shops: mapped only in Kigali, so not counted as a gap anywhere.
    s('coffee-shops', [['11', 5], ['12', 5]]),
  ];

  it('builds a cell per district and category, with the national rate per category', () => {
    const m = gapMatrix(stats, D.slice(0, 3), ['finance', 'tourism']);
    expect(m.national.finance).toBeCloseTo(54 / 50);
    const gis = m.rows.find((r) => r.id === '22')!;
    expect(gis.cells.map((c) => c.count)).toEqual([4, 0]);
    expect(gis.cells[0].ratio).toBeCloseTo(0.4 / (54 / 50));
  });

  it('lists districts under half the national rate, ignoring categories mapped in few districts', () => {
    const m = gapMatrix(stats, D.slice(0, 3), ['finance', 'tourism']);
    expect(coverage(stats, 'tourism')).toBe(2);
    // Floor of 3: banks (3 districts) count, coffee shops (2) do not.
    expect(mostLacking(m, stats, 3)).toEqual([{ id: '22', name: 'Gisagara', lacking: ['finance'] }]);
    expect(mostLacking(m, stats, 2)).toEqual([{ id: '22', name: 'Gisagara', lacking: ['finance', 'tourism'] }]);
    // With the usual floor of 10 districts, nothing here is covered enough to call a gap.
    expect(mostLacking(m, stats)).toEqual([]);
  });
});
