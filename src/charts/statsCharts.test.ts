import { describe, expect, it } from 'vitest';
import { activityOption, internetOption, labourOption, neetEducationOption, provinceCompareOption, schoolRatesOption } from './statsCharts';

type Opt = {
  series: { name: string; data: { value: number; itemStyle?: { opacity?: number } }[] }[];
  yAxis: { data?: string[] } | { data?: string[] }[];
  xAxis: { data?: string[] } | { data?: string[] }[];
};
const o = (x: unknown) => x as Opt;

describe('statsCharts', () => {
  it('labourOption: one series per survey round over the three statuses', () => {
    const opt = o(labourOption([
      { period: 'Aug 2022', employed: 1, unemployed: 2, outside: 3 },
      { period: 'Aug 2023', employed: 4, unemployed: 5, outside: 6 },
    ], 'light'));
    expect(opt.series.map((s) => s.name)).toEqual(['Aug 2022', 'Aug 2023']);
    expect(opt.series[1].data.map((d) => d.value)).toEqual([4, 5, 6]);
  });

  it('provinceCompareOption: before and now per province, dimming the others when a province is chosen', () => {
    const rows = [{ province: 'Northern', now: 89, before: 84.9 }, { province: 'Kigali', now: 94.1, before: 91.4 }];
    const opt = o(provinceCompareOption(rows, '2018', '2025', 'Kigali', 'light'));
    expect(opt.series.map((s) => s.name)).toEqual(['2018', '2025']);
    const now = opt.series[1].data;
    expect(now.map((d) => d.value)).toEqual([89, 94.1]);
    expect(now[0].itemStyle?.opacity).toBeLessThan(1);
    expect(now[1].itemStyle?.opacity).toBe(1);
  });

  it('neetEducationOption, internetOption, schoolRatesOption and activityOption carry the values through', () => {
    expect(o(neetEducationOption([{ level: 'None', pct: 35.4 }], 'light')).series[0].data[0].value).toBe(35.4);
    expect(o(internetOption([{ area: 'Urban', pct: 48.6 }, { area: 'Rural', pct: 18 }], 'light')).series[0].data.map((d) => d.value)).toEqual([48.6, 18]);
    const rates = o(schoolRatesOption([{ level: 'Primary', dropout: 5.2, repetition: 29.7, promotion: 65.1 }], 'light'));
    expect(rates.series.map((s) => s.name)).toEqual(['Promotion', 'Repetition', 'Dropout']);
    const act = o(activityOption([{ activity: 'Agriculture', share: 53.3, male: 45.5, female: 61.1, urban: 16.1, rural: 69.1 }], 'light'));
    expect(act.series.map((s) => s.name)).toEqual(['All working youth', 'Male', 'Female']);
    expect(act.series[2].data[0].value).toBe(61.1);
  });
});
