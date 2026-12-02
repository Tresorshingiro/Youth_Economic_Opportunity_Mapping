import { describe, expect, it } from 'vitest';
import { breakdownOption, cellTarget, gapRankOption, heatmapOption, GAP_COLOR } from './gapCharts';
import type { DistrictRate, GapMatrix } from '../data/gaps';

const row = (id: string, name: string, rate: number | null, ratio: number | null): DistrictRate => ({ id, name, province: 'P', youth: 1000, count: 1, rate, ratio });

type Bar = { yAxis: { data: string[] }; series: { data: { value: number; itemStyle: { color: string } }[]; markLine?: { data: { xAxis: number }[] } }[] };

describe('gapRankOption', () => {
  it('ranks districts, colours those under Rwanda in the gap colour and marks the national rate', () => {
    const o = gapRankOption([row('11', 'A', 4, 2), row('12', 'B', 1, 0.5), row('13', 'C', null, null)], 2, null, 'light', '#16a34a') as unknown as Bar;
    expect(o.yAxis.data).toEqual(['A', 'B']);
    expect(o.series[0].data.map((d) => d.itemStyle.color)).toEqual(['#16a34a', GAP_COLOR.light]);
    expect(o.series[0].markLine?.data[0].xAxis).toBe(2);
  });
});

describe('heatmapOption', () => {
  it('puts a cell per district and category, its ratio capped at 2, named for clicks', () => {
    const m: GapMatrix = {
      cats: ['finance', 'mining'],
      national: { finance: 1, mining: 2 },
      rows: [{ id: '22', name: 'Gisagara', cells: [
        { cat: 'finance', count: 1, rate: 0.4, ratio: 0.4 },
        { cat: 'mining', count: 90, rate: 9, ratio: 4.5 },
      ] }],
    };
    const o = heatmapOption(m, 'light', null) as unknown as { series: { data: { name: string; value: [number, number, number] }[] }[] };
    expect(o.series[0].data).toEqual([
      expect.objectContaining({ name: '22|finance', value: [0, 0, 0.4] }),
      expect.objectContaining({ name: '22|mining', value: [1, 0, 2] }),
    ]);
  });
});

describe('breakdownOption', () => {
  it('keeps the twelve largest values', () => {
    const rows = Array.from({ length: 15 }, (_, i) => ({ value: `v${i}`, count: 15 - i }));
    const o = breakdownOption(rows, 'light', '#000') as unknown as Bar;
    expect(o.yAxis.data).toHaveLength(12);
    expect(o.yAxis.data[0]).toBe('v0');
  });
});

describe('cellTarget', () => {
  it('reads the district and category from a heatmap cell, and nothing else', () => {
    expect(cellTarget('22|finance')).toEqual({ district: '22', cat: 'finance' });
    expect(cellTarget('22|foo')).toBeNull();
    expect(cellTarget('Gisagara')).toBeNull();
    expect(cellTarget('x|mining')).toBeNull();
  });
});
