import { describe, expect, it } from 'vitest';
import { branchByGroupOption, centresOption, districtStatusOption, labourAreaOption, neetGroupsOption, neetSexRoundsOption, populationGrowthOption, programmeOption, provinceCompareOption } from './statsCharts';
import type { CentreSummary } from '../data/youthCenters';

type Opt = { series: { name: string; data: { value: number; itemStyle: { opacity: number } }[] }[]; yAxis: { data: string[] } };

describe('statistics charts', () => {
  it('stacks each district by labour status, most youth first, fading districts not picked', () => {
    const o = districtStatusOption([
      { id: '11', name: 'Small', province: 'Kigali', employed: 10, unemployed: 5, outside: 5 },
      { id: '12', name: 'Big', province: 'Kigali', employed: 60, unemployed: 20, outside: 20 },
    ], '11', 'light') as { yAxis: { data: string[] }; series: { name: string; stack: string; data: { value: number; itemStyle: { opacity: number } }[] }[] };
    expect(o.yAxis.data).toEqual(['Big', 'Small']);
    expect(o.series.map((s) => s.name)).toEqual(['Employed', 'Unemployed', 'Outside labour force']);
    expect(o.series.every((s) => s.stack === 'status')).toBe(true);
    expect(o.series[0].data.map((d) => d.value)).toEqual([60, 10]);
    expect(o.series[0].data.map((d) => d.itemStyle.opacity)).toEqual([0.4, 1]);
  });
  it('compares two survey rounds per province and fades the provinces not chosen', () => {
    const o = provinceCompareOption([{ province: 'Kigali', now: 94.1, before: 91.4 }, { province: 'Eastern', now: 84.4, before: 83.1 }], '2018', '2025', 'Eastern', 'light') as unknown as Opt;
    expect(o.series.map((s) => s.name)).toEqual(['2018', '2025']);
    expect(o.series[1].data.map((d) => d.itemStyle.opacity)).toEqual([0.3, 1]);
  });

  it('stacks the branches of work to 100% in each group', () => {
    const o = branchByGroupOption([
      { activity: 'Agriculture', share: 53.3, male: 45.5, female: 61.1, urban: 16.1, rural: 69.1 },
      { activity: 'Services', share: 46.7, male: 54.5, female: 38.9, urban: 83.9, rural: 30.9 },
    ], 'light') as unknown as Opt;
    expect(o.yAxis.data).toEqual(['All working youth', 'Young women', 'Young men', 'Urban areas', 'Rural areas']);
    expect(o.series[0].data[1].value + o.series[1].data[1].value).toBeCloseTo(100);
  });

  it('shows one bar per status for the round asked', () => {
    const o = labourAreaOption([
      { period: 'Dec 2023', status: 'Employed', urban: 23.2, rural: 76.8 },
      { period: 'May 2024', status: 'Employed', urban: 35.1, rural: 64.9 },
    ], 'May 2024', 'light') as unknown as Opt;
    expect(o.series[0].data.map((d) => d.value)).toEqual([35.1]);
  });

  it('splits NEET youth into women and men per round', () => {
    const o = neetSexRoundsOption([{ period: 'Aug 2023', rate: 33.2, count: 1000, population: 0, female: 60, male: 40 }], 'light') as unknown as Opt;
    expect(o.series.map((s) => s.data[0].value)).toEqual([600, 400]);
    // Wide enough to hold a figure such as "675.4k" inside each segment.
    expect((o as unknown as { series: { barMaxWidth: number }[] }).series.every((s) => s.barMaxWidth >= 64)).toBe(true);
  });

  it('compares the youth population across surveys', () => {
    const o = populationGrowthOption([
      { label: 'EICV5', year: '2018', total: 10, male: 4, female: 6 },
      { label: 'EICV7', year: '2025', total: 12, male: 5, female: 7 },
    ], 'light') as unknown as Opt;
    expect(o.series.map((s) => s.name)).toEqual(['EICV5 (2018)', 'EICV7 (2025)']);
    expect(o.series[1].data.map((d) => d.value)).toEqual([12, 7, 5]);
  });

  const summary: CentreSummary = {
    total: 300, male: 150, female: 100, centresReporting: 2,
    byTheme: [], byMonth: [],
    byProgramme: [{ name: 'Visits', theme: 'visits', male: 150, female: 100, total: 300 }],
    byCentre: [{ id: 'a', name: 'Kimisagara', total: 250, male: 0, female: 0 }, { id: 'b', name: 'Gatsibo', total: 50, male: 0, female: 0 }],
    health: { counselledTested: 0,stiScreened: 0, condomBeneficiaries: 0, condomsDistributed: 0, pregnancyTests: 0 },
  };

  it('adds a "sex not recorded" part where a programme has a total without sexes', () => {
    const o = programmeOption(summary, 'light') as unknown as Opt;
    expect(o.series.map((s) => s.name)).toEqual(['Young women', 'Young men', 'Sex not recorded']);
    expect(o.series[2].data[0].value).toBe(50);
  });

  it('fades centres outside the area picked', () => {
    const o = centresOption(summary, 'light', (id) => id === 'b') as unknown as Opt;
    expect(o.series[0].data.map((d) => d.itemStyle.opacity)).toEqual([0.35, 1]);
  });
});

describe('neetGroupsOption (NEET rate by group, LFS 2025)', () => {
  const groups = [
    { category: 'Sex', group: 'Male', rate: 18.34 },
    { category: 'Sex', group: 'Female', rate: 30.49 },
    { category: 'Education', group: 'Upper secondary', rate: 27.42 },
    { category: 'Subsistence agriculture', group: 'Took part', rate: 36.85 },
  ];

  it('puts a heading before each block and a bar for each group', () => {
    const opt = neetGroupsOption(groups, { rate: 24.4, period: '2025' }, 'light') as {
      yAxis: { data: string[]; axisLabel: { formatter: (k: string) => string } };
      series: { data: { value: number | null }[]; markLine?: { data: { xAxis: number }[] } }[];
    };
    const labels = opt.yAxis.data.map(opt.yAxis.axisLabel.formatter);
    expect(labels).toEqual(['{h|SEX}', 'Male', 'Female', '{h|EDUCATION}', 'Upper secondary', '{h|SUBSISTENCE AGRICULTURE}', 'Took part']);
    expect(opt.series[0].data.map((d) => d.value)).toEqual([null, 18.34, 30.49, null, 27.42, null, 36.85]);
    expect(opt.series[0].markLine?.data[0].xAxis).toBe(24.4);
  });

  it('needs no heading for one block alone (one chart per group)', () => {
    const opt = neetGroupsOption(groups.filter((g) => g.category === 'Sex'), null, 'light') as {
      yAxis: { data: string[]; axisLabel: { formatter: (k: string) => string } };
    };
    expect(opt.yAxis.data.map(opt.yAxis.axisLabel.formatter)).toEqual(['Male', 'Female']);
  });

  it('draws no national line without a 2025 rate', () => {
    const opt = neetGroupsOption(groups, null, 'light') as { series: { markLine?: unknown }[] };
    expect(opt.series[0].markLine).toBeUndefined();
  });
});
