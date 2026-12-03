import { describe, expect, it } from 'vitest';
import { categoryCounts, coverage, districtRates, gapMatrix } from './gaps';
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

  it('gives each district its rate per 10,000 youth, most first, no rate without youth', () => {
    const rows = districtRates(counts, D);
    expect(rows.map((r) => [r.id, r.rate])).toEqual([['11', 2], ['12', 1], ['22', 0], ['99', null]]);
    expect(rows[3].count).toBe(0);
    expect(rows[0]).not.toHaveProperty('ratio');
  });
});

describe('gap matrix', () => {
  const stats = [
    s('banks', [['11', 20], ['12', 30], ['22', 4]]),
    s('coffee-shops', [['11', 5], ['12', 5]]),
  ];

  it('builds a cell per district and category: its rate, its share of the top rate and its place', () => {
    const m = gapMatrix(stats, D.slice(0, 3), ['finance', 'tourism']);
    expect(m).not.toHaveProperty('national');
    const cell = (id: string, i: number) => m.rows.find((r) => r.id === id)!.cells[i];
    // Banks per 10,000 youth: Nyarugenge 2, Gasabo 1, Gisagara 0.4.
    expect([cell('11', 0).share, cell('12', 0).share, cell('22', 0).share]).toEqual([1, 0.5, 0.2]);
    expect([cell('11', 0).rank, cell('22', 0).rank]).toEqual([1, 3]);
    expect(m.rated.finance).toBe(3);
    expect(cell('22', 1)).toMatchObject({ count: 0, rate: 0, share: 0 });
    expect(coverage(stats, 'tourism')).toBe(2);
  });
});
