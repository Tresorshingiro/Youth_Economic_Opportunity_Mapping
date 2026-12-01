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

const ALL_BUT_BEVERAGE = new Set<SectorId>(['trade', 'industry', 'finance', 'agriculture', 'tourism', 'transport', 'partners']);

describe('aggregate', () => {
  it('excludes beverage retail from the total when its chip is off', () => {
    expect(aggregate(STATS, ALL_BUT_BEVERAGE, null, DISTRICTS).total).toBe(35);
  });

  it('includes beverage retail when its chip is on', () => {
    const on = new Set<SectorId>([...ALL_BUT_BEVERAGE, 'beverage']);
    expect(aggregate(STATS, on, null, DISTRICTS).total).toBe(3535);
  });

  it('lists failed layers and keeps going', () => {
    const a = aggregate(STATS, ALL_BUT_BEVERAGE, null, DISTRICTS);
    expect(a.failed).toEqual(['fda']);
    expect(a.byLayer.find((l) => l.key === 'fda')).toBeUndefined();
  });

  it('counts only the selected district', () => {
    expect(aggregate(STATS, ALL_BUT_BEVERAGE, '12', DISTRICTS).total).toBe(25);
  });

  it('flags a layer with no records in the selected district', () => {
    const cov = aggregate(STATS, ALL_BUT_BEVERAGE, '37', DISTRICTS).coverage;
    const banks = cov.find((c) => c.key === 'banks')!;
    expect(banks.hasDataInSelected).toBe(false);
    expect(banks.districtsWithData).toBe(2);
    expect(banks.of).toBe(3);
  });

  it('leaves hasDataInSelected null when no district is selected', () => {
    expect(aggregate(STATS, ALL_BUT_BEVERAGE, null, DISTRICTS).coverage[0].hasDataInSelected).toBeNull();
  });

  it('ranks top districts by total, largest first, split by sector', () => {
    const top = aggregate(STATS, ALL_BUT_BEVERAGE, null, DISTRICTS).topDistricts;
    expect(top.map((d) => d.name)).toEqual(['Gasabo', 'Nyarugenge']);
    expect(top[0].bySector.finance).toBe(20);
    expect(top[0].bySector.tourism).toBe(5);
  });

  it('limits top districts to 10', () => {
    const many = Array.from({ length: 14 }, (_, i) => district(String(10 + i), `D${i}`));
    const s = [stats('banks', many.map((d, i) => [d.id, i + 1] as [string, number]))];
    expect(aggregate(s, ALL_BUT_BEVERAGE, null, many).topDistricts).toHaveLength(10);
  });

  it('skips individually hidden layers', () => {
    expect(aggregate(STATS, ALL_BUT_BEVERAGE, null, DISTRICTS, new Set(['hotels'])).total).toBe(30);
  });

  it('reports sector totals, largest first', () => {
    const by = aggregate(STATS, ALL_BUT_BEVERAGE, null, DISTRICTS).bySector;
    expect(by[0]).toEqual({ id: 'finance', count: 30 });
  });
});
