import { describe, expect, it } from 'vitest';
import { rankOption } from './districtCharts';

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
