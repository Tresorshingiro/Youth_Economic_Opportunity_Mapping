import { describe, expect, it } from 'vitest';
import { aggregate, type LayerStats } from './economy';
import type { District } from './youth';
import type { SectorId } from '../config/sectors';

const district = (id: string, name: string): District => ({
  id, name, province: 'P', total: 0, age: { a16_20: 0, a21_25: 0, a26_30: 0 }, male: 0, female: 0,
  sexByAge: { male: [0, 0, 0], female: [0, 0, 0] }, youthPct: 0,
});

const DISTRICTS = [district('11', 'Nyarugenge'), district('12', 'Gasabo'), district('37', 'Nyamasheke')];

const stats = (key: string, entries: [string, number][], status: 'ok' | 'failed' = 'ok'): LayerStats => ({
  key, status, byDistrict: new Map(entries),
});

const STATS: LayerStats[] = [
  stats('banks', [['11', 10], ['12', 20]]),
  stats('bralirwa', [['11', 1000], ['12', 2000], ['37', 500]]),
  stats('hotels', [['12', 5]]),
  stats('fda', [], 'failed'),
];

const ALL_CATEGORIES = new Set<SectorId>(['trade', 'industry', 'mining', 'finance', 'agriculture', 'tourism', 'transport', 'health', 'partners']);

/** Without the Bralirwa layer, which the page hides by default. */
const BASE = STATS.filter((s) => s.key !== 'bralirwa');

describe('aggregate', () => {
  it('excludes Bralirwa selling points from the total while that layer is hidden', () => {
    expect(aggregate(STATS, ALL_CATEGORIES, null, DISTRICTS, new Set(['bralirwa'])).total).toBe(35);
  });

  it('counts Bralirwa selling points under Industry when shown', () => {
    const a = aggregate(STATS, ALL_CATEGORIES, null, DISTRICTS);
    expect(a.total).toBe(3535);
    expect(a.bySector.find((s) => s.id === 'industry')?.count).toBe(3500);
  });

  it('lists failed layers and keeps going', () => {
    const a = aggregate(BASE, ALL_CATEGORIES, null, DISTRICTS);
    expect(a.failed).toEqual(['fda']);
    expect(a.byLayer.find((l) => l.key === 'fda')).toBeUndefined();
  });

  it('counts only the selected district', () => {
    expect(aggregate(BASE, ALL_CATEGORIES, '12', DISTRICTS).total).toBe(25);
  });

  it('sums the districts of a province', () => {
    expect(aggregate(BASE, ALL_CATEGORIES, { districtIds: ['11', '12'] }, DISTRICTS).total).toBe(35);
  });

  it('uses per-area counts below district level', () => {
    const scope = { districtIds: ['12'], counts: new Map([['banks', 3], ['hotels', 1]]) };
    const a = aggregate(BASE, ALL_CATEGORIES, scope, DISTRICTS);
    expect(a.total).toBe(4);
    expect(a.coverage.find((c) => c.key === 'hotels')!.hasDataInSelected).toBe(true);
  });

  it('flags a layer with no records in the selected district', () => {
    const cov = aggregate(BASE, ALL_CATEGORIES, '37', DISTRICTS).coverage;
    const banks = cov.find((c) => c.key === 'banks')!;
    expect(banks.hasDataInSelected).toBe(false);
    expect(banks.districtsWithData).toBe(2);
    expect(banks.of).toBe(3);
  });

  it('leaves hasDataInSelected null when no district is selected', () => {
    expect(aggregate(BASE, ALL_CATEGORIES, null, DISTRICTS).coverage[0].hasDataInSelected).toBeNull();
  });

  it('ranks districts by total, largest first, split by sector', () => {
    const top = aggregate(BASE, ALL_CATEGORIES, null, DISTRICTS).byDistrict.filter((d) => d.total > 0);
    expect(top.map((d) => d.name)).toEqual(['Gasabo', 'Nyarugenge']);
    expect(top[0].bySector.finance).toBe(20);
    expect(top[0].bySector.tourism).toBe(5);
  });

  it('lists every district, including those with nothing mapped', () => {
    const many = Array.from({ length: 14 }, (_, i) => district(String(10 + i), `D${i}`));
    const s = [stats('banks', many.map((d, i) => [d.id, i + 1] as [string, number]))];
    const all = aggregate(s, ALL_CATEGORIES, null, many).byDistrict;
    expect(all).toHaveLength(14);
    expect(all.map((d) => d.total)).toEqual([...all.map((d) => d.total)].sort((a, b) => b - a));
  });

  it('skips individually hidden layers', () => {
    expect(aggregate(BASE, ALL_CATEGORIES, null, DISTRICTS, new Set(['hotels'])).total).toBe(30);
  });

  it('reports sector totals, largest first', () => {
    const by = aggregate(BASE, ALL_CATEGORIES, null, DISTRICTS).bySector;
    expect(by[0]).toEqual({ id: 'finance', count: 30 });
  });
});
