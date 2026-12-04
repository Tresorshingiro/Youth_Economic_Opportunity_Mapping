import { describe, expect, it } from 'vitest';
import { breakdownOption, cellTarget, heatmapOption, layerStackOption, pairedDistrictOption } from './gapCharts';
import type { DistrictRate, GapMatrix } from '../data/gaps';

const row = (id: string, name: string, rate: number | null): DistrictRate => ({ id, name, province: 'P', youth: 1000, count: 1, rate });

type Bar = { yAxis: { data: string[] }; series: { data: { value: number; itemStyle: { color: string } }[]; markLine?: unknown }[] };

describe('pairedDistrictOption', () => {
  it('shows sites and the rate per 10,000 youth on one list of districts, most sites first, with no national line', () => {
    const rows = [{ ...row('11', 'A', 4), count: 2 }, { ...row('12', 'B', 1), count: 9 }, { ...row('13', 'C', null), count: 0 }];
    const o = pairedDistrictOption(rows, null, 'light', '#16a34a') as unknown as { yAxis: { data: string[] }[]; series: { data: { value: number }[] }[] };
    expect(o.yAxis[0].data).toEqual(['B', 'A', 'C']);
    expect(o.yAxis[1].data).toEqual(o.yAxis[0].data);
    expect(o.series[0].data.map((d) => d.value)).toEqual([9, 2, 0]);
    expect(o.series[1].data.map((d) => d.value)).toEqual([1, 4, 0]);
    expect(JSON.stringify(o)).not.toMatch(/rwanda/i);
  });
});

describe('layerStackOption', () => {
  it('stacks each sub-category per district, most sites first, with the total on a bar the legend leaves out', () => {
    const o = layerStackOption(
      [{ id: '11', name: 'A', province: 'P', byLayer: { a: 1, b: 1 } }, { id: '12', name: 'B', province: 'P', byLayer: { a: 5 } }],
      [{ key: 'a', title: 'Hotels', color: '#000' }, { key: 'b', title: 'Bars', color: '#111' }], null, 'light',
    ) as unknown as { legend: { data: string[] }; yAxis: { data: string[] }; series: { name: string }[] };
    expect(o.yAxis.data).toEqual(['B', 'A']);
    expect(o.series.map((s) => s.name)).toEqual(['Hotels', 'Bars', 'Total']);
    expect(o.legend.data).toEqual(['Hotels', 'Bars']);
  });
});
describe('heatmapOption', () => {
  it('puts a cell per district and category, shaded by its share of the column top, named for clicks', () => {
    const m: GapMatrix = {
      cats: ['finance', 'mining'],
      rated: { finance: 1, mining: 1 },
      rows: [{ id: '22', name: 'Gisagara', cells: [
        { cat: 'finance', count: 1, rate: 0.4, share: 0.5, rank: 2 },
        { cat: 'mining', count: 90, rate: 9, share: 1, rank: 1 },
      ] }],
    };
    const o = heatmapOption(m, 'light', null) as unknown as { series: { data: { name: string; value: [number, number, number] }[] }[] };
    expect(o.series[0].data).toEqual([
      expect.objectContaining({ name: '22|finance', value: [0, 0, 0.5] }),
      expect.objectContaining({ name: '22|mining', value: [1, 0, 1] }),
    ]);
    expect(JSON.stringify(o)).not.toMatch(/rwanda/i);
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
