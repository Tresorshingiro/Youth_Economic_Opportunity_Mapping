import { describe, expect, it } from 'vitest';
import { mirrorOption, rankOption } from './districtCharts';

describe('mirrorOption', () => {
  const rows = [
    { id: '11', name: 'Nyarugenge', province: 'Kigali', left: 100, right: 9 },
    { id: '44', name: 'Burera', province: 'Northern', left: 3000, right: 2 },
  ];
  type M = { yAxis: { data: string[]; gridIndex: number }[]; xAxis: { inverse?: boolean; gridIndex: number }[]; series: { name: string; xAxisIndex: number; data: { value: number; itemStyle: { opacity: number } }[] }[] };
  it('puts the left value on a reversed axis and the right on its own, both sorted by the left value', () => {
    const o = mirrorOption(rows, null, 'light', { left: { name: 'Youth job seekers', color: '#0f766e' }, right: { name: 'Sites', color: '#2563eb' } }) as unknown as M;
    expect(o.yAxis[0].data).toEqual(['Burera', 'Nyarugenge']);
    expect(o.yAxis[1].data).toEqual(['Burera', 'Nyarugenge']);
    expect(o.xAxis[0].inverse).toBe(true);
    expect(o.xAxis[1].inverse).toBeFalsy();
    expect(o.series.map((s) => [s.name, s.xAxisIndex])).toEqual([['Youth job seekers', 0], ['Sites', 1]]);
    expect(o.series[0].data.map((d) => d.value)).toEqual([3000, 100]);
    expect(o.series[1].data.map((d) => d.value)).toEqual([2, 9]);
  });
  it('fades the districts not picked on both sides', () => {
    const o = mirrorOption(rows, '11', 'light', { left: { name: 'A', color: '#000' }, right: { name: 'B', color: '#111' } }) as unknown as M;
    expect(o.series[0].data.map((d) => d.itemStyle.opacity)).toEqual([0.45, 1]);
    expect(o.series[1].data.map((d) => d.itemStyle.opacity)).toEqual([0.45, 1]);
  });
});

type Opt = { yAxis: { data: string[] }; series: { data: { value: unknown; name?: string; symbolSize?: number; itemStyle: { opacity: number } }[]; markLine?: { data: { xAxis?: number; yAxis?: number }[] } }[] };

describe('rankOption', () => {
  it('ranks districts highest first and fades the ones not picked', () => {
    const o = rankOption(
      [{ id: '11', name: 'Nyarugenge', province: 'Kigali', value: 3 }, { id: '12', name: 'Gasabo', province: 'Kigali', value: 9 }],
      '11', 'light', { name: 'Unemployment', color: '#000', show: (v) => `${v}%` },
    ) as unknown as Opt;
    expect(o.yAxis.data).toEqual(['Gasabo', 'Nyarugenge']);
    expect(o.series[0].data.map((d) => d.itemStyle.opacity)).toEqual([0.45, 1]);
  });
});
