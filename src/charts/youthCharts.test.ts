import { describe, expect, it } from 'vitest';
import { ageMixOption, ageOption, ageSexOption, districtRankOption, educationMixOption, neetRankOption, provinceOption, provinceRateOption } from './youthCharts';
import { provinceGroups, type District } from '../data/youth';

const make = (i: number): District => ({
  id: String(11 + i),
  name: `D${i}`,
  province: i % 2 ? 'North' : 'South',
  total: 1000 + i * 37 * (i % 3 ? 1 : -1) + i * 100,
  age: { a16_20: 400, a21_25: 350, a26_30: 250 + i },
  male: 480,
  female: 520,
  sexByAge: { male: [190, 170, 120], female: [210, 180, 130] },
  youthPct: 30,
});
const THIRTY = Array.from({ length: 30 }, (_, i) => make(i));

type Bar = { value: number; itemStyle: { opacity: number } };
type Opt = { yAxis: { data: string[]; inverse?: boolean }; xAxis: { data?: string[] }; series: { name: string; data: (Bar | number)[] }[] };

describe('districtRankOption', () => {
  it('lists all 30 districts, largest first, top of the chart', () => {
    const o = districtRankOption(THIRTY, null, 'light') as unknown as Opt;
    expect(o.yAxis.data).toHaveLength(30);
    expect(o.yAxis.inverse).toBe(true);
    const values = (o.series[0].data as Bar[]).map((d) => d.value);
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });

  it('dims every bar except the selected district', () => {
    const o = districtRankOption(THIRTY, '15', 'light') as unknown as Opt;
    const idx = o.yAxis.data.indexOf('D4');
    const bars = o.series[0].data as Bar[];
    expect(bars[idx].itemStyle.opacity).toBe(1);
    expect(bars.filter((_, i) => i !== idx).every((b) => b.itemStyle.opacity === 0.45)).toBe(true);
  });

  it('keeps every bar at full strength without a selection', () => {
    const bars = (districtRankOption(THIRTY, null, 'light') as unknown as Opt).series[0].data as Bar[];
    expect(bars.every((b) => b.itemStyle.opacity === 1)).toBe(true);
  });

  it('counts and ranks the picked sex and age group', () => {
    const a = { ...make(0), id: 'a', name: 'A', total: 100, female: 70, male: 30, sexByAge: { female: [30, 25, 15], male: [10, 10, 10] } } as District;
    const b = { ...make(1), id: 'b', name: 'B', total: 120, female: 50, male: 70, sexByAge: { female: [20, 20, 10], male: [30, 20, 20] } } as District;
    const women = districtRankOption([a, b], null, 'light', 'all', 'female') as unknown as Opt;
    expect(women.yAxis.data).toEqual(['A', 'B']);
    expect((women.series[0].data as Bar[]).map((d) => d.value)).toEqual([70, 50]);
    expect(women.series[0].name).toBe('Young women (16–30)');
    const men2125 = districtRankOption([a, b], null, 'light', 1, 'male') as unknown as Opt;
    expect((men2125.series[0].data as Bar[]).map((d) => d.value)).toEqual([20, 10]);
  });
});

describe('ageMixOption', () => {
  it('shows the 10 largest districts unless asked for all', () => {
    expect((ageMixOption(THIRTY, null, 'light', false) as unknown as Opt).yAxis.data).toHaveLength(10);
    expect((ageMixOption(THIRTY, null, 'light', true) as unknown as Opt).yAxis.data).toHaveLength(30);
  });
  it('stacks the three age groups', () => {
    const o = ageMixOption(THIRTY, null, 'light', false) as unknown as Opt;
    expect(o.series.map((s) => s.name)).toEqual(['16–20', '21–25', '26–30']);
  });
  it('always includes the selected district', () => {
    const o = ageMixOption(THIRTY, '11', 'light', false) as unknown as Opt;
    expect(o.yAxis.data).toContain('D0');
  });
});

describe('ageSexOption', () => {
  it('has one Male and one Female series over the age groups', () => {
    const o = ageSexOption({ male: [1, 2, 3], female: [4, 5, 6] }, 'light') as unknown as Opt;
    expect(o.series.map((s) => s.name)).toEqual(['Male', 'Female']);
    expect(o.xAxis.data).toEqual(['16–20', '21–25', '26–30']);
  });
});

describe('ageOption / provinceOption', () => {
  it('ageOption has three slices', () => {
    const o = ageOption([10, 20, 30], 'light') as unknown as { series: { data: unknown[] }[] };
    expect(o.series[0].data).toHaveLength(3);
  });
  it('educationMixOption has one slice per level and leads with upper secondary or more', () => {
    const o = educationMixOption([10, 40, 30, 15, 5], ['None', 'Primary', 'Lower', 'Upper', 'University'], 'light') as unknown as { title: { text: string }; series: { data: unknown[] }[] };
    expect(o.series[0].data).toHaveLength(5);
    expect(o.title.text).toBe('20%');
  });
  it('provinceOption has one slice per province', () => {
    const o = provinceOption([{ name: 'A', total: 2 }, { name: 'B', total: 1 }], 'light') as unknown as { series: { data: unknown[] }[] };
    expect(o.series[0].data).toHaveLength(2);
  });
});

describe('provinceOption legend (screenshot: labels ran into the donut)', () => {
  it('uses short province names and keeps the legend clear of the ring', () => {
    const o = provinceOption([{ name: 'Estern Province', total: 3 }, { name: 'City of Kigali', total: 2 }], 'light') as unknown as {
      series: { data: { name: string }[]; center: string[]; radius: string[] }[];
      legend: { left?: string; right?: unknown };
    };
    expect(o.series[0].data.map((d) => d.name)).toEqual(['Eastern', 'Kigali']);
    expect(o.legend.right).toBeUndefined();
    const legendLeft = parseFloat(o.legend.left!);
    const centre = parseFloat(o.series[0].center[0]);
    // The ring's outer radius is a share of half the smaller side; on these cards (height < width) it stays
    // well inside 22% of the width, so the legend must start at least that far right of the centre.
    expect(legendLeft - centre).toBeGreaterThanOrEqual(24);
  });
});
describe('provinceOption with a province chosen', () => {
  it('fades the other provinces and puts the chosen one in the centre', () => {
    const o = provinceOption([{ name: 'Estern Province', total: 300 }, { name: 'City of Kigali', total: 100 }], 'light', 'City of Kigali') as unknown as {
      series: { data: { name: string; itemStyle: { opacity: number } }[] }[];
      title: { text: string; subtext: string };
    };
    expect(o.series[0].data.map((d) => d.itemStyle.opacity)).toEqual([0.25, 1]);
    expect(o.title.text).toBe('25%');
    expect(o.title.subtext).toBe('Kigali');
  });
  it('shows the national total when no province is chosen', () => {
    const o = provinceOption([{ name: 'A', total: 300 }, { name: 'B', total: 100 }], 'light', 'all') as unknown as { title: { text: string; subtext: string } };
    expect(o.title.subtext).toBe('youth');
  });
});
describe('neetRankOption', () => {
  const rows = [
    { id: '11', name: 'Nyarugenge', province: 'Kigali', neet: 19.4, unemployment: 12.4, earnings: 80000 },
    { id: '22', name: 'Gisagara', province: 'South', neet: 35.5, unemployment: 12.3, earnings: 26000 },
  ];

  it('lists districts highest NEET first and dims the others when one is selected', () => {
    const o = neetRankOption(rows, '11', 'light', 2025) as { yAxis: { data: string[] }; series: { data: { value: number; itemStyle: { opacity: number } }[] }[] };
    expect(o.yAxis.data).toEqual(['Gisagara', 'Nyarugenge']);
    expect(o.series[0].data.map((d) => d.itemStyle.opacity)).toEqual([0.45, 1]);
  });
});

describe('neetRankOption by sex', () => {
  const rows = [
    { id: 'a', name: 'A', province: 'P', neet: 30, unemployment: null, earnings: null, bySex: { female: 100, male: 90 } },
    { id: 'b', name: 'B', province: 'P', neet: 20, unemployment: null, earnings: null, bySex: { female: 300, male: 250 } },
  ];
  type O = { yAxis: { data: string[] }; series: { name: string; data: { value: number }[] }[] };

  it('ranks by rate with both sexes', () => {
    const o = neetRankOption(rows, null, 'light', 2025) as unknown as O;
    expect(o.yAxis.data).toEqual(['A', 'B']);
    expect(o.series[0].data.map((d) => d.value)).toEqual([30, 20]);
  });

  it('ranks by the number of NEET young women when Female is picked', () => {
    const o = neetRankOption(rows, null, 'light', 2025, 'female') as unknown as O;
    expect(o.yAxis.data).toEqual(['B', 'A']);
    expect(o.series[0].data.map((d) => d.value)).toEqual([300, 100]);
    expect(o.series[0].name).toBe('NEET young women');
  });
});

describe('the age and sex filter reaches the population charts', () => {
  const two = [
    { ...make(0), id: 'a', name: 'A', province: 'Eastern Province', sexByAge: { male: [10, 20, 30] as [number, number, number], female: [1, 2, 300] as [number, number, number] } },
    { ...make(1), id: 'b', name: 'B', province: 'City of Kigali', sexByAge: { male: [100, 200, 300] as [number, number, number], female: [5, 5, 5] as [number, number, number] } },
  ];

  it('counts only the picked group per province, each province keeping its colour', () => {
    const groups = provinceGroups(two, 2, 'female');
    expect(groups).toEqual([{ name: 'Eastern Province', total: 300 }, { name: 'City of Kigali', total: 5 }]);
    const all = provinceOption(provinceGroups(two), 'light') as unknown as { series: { data: { name: string; itemStyle: { color: string } }[] }[] };
    const women = provinceOption(groups, 'light', 'all', 'young women') as unknown as { series: { data: { name: string; itemStyle: { color: string } }[] }[]; title: { subtext: string } };
    const color = (o: typeof all, n: string) => o.series[0].data.find((d) => d.name === n)!.itemStyle.color;
    expect(color(women, 'Kigali')).toBe(color(all, 'Kigali'));
    expect(women.title.subtext).toBe('young women');
  });

  it('highlights the picked age group in the age donut', () => {
    const o = ageOption([10, 20, 30], 'light', 1, 'young men') as unknown as { title: { text: string; subtext: string }; series: { data: { itemStyle: { opacity: number } }[] }[] };
    expect(o.title).toMatchObject({ text: '33%', subtext: '21–25' });
    expect(o.series[0].data.map((d) => d.itemStyle.opacity)).toEqual([0.25, 1, 0.25]);
  });

  it('fades the sex and age groups not picked in the age-by-sex bars', () => {
    const o = ageSexOption({ male: [1, 2, 3], female: [4, 5, 6] }, 'light', 0, 'female') as unknown as Opt;
    const op = (s: number) => o.series[s].data.map((d) => (d as Bar).itemStyle.opacity);
    expect(op(0)).toEqual([0.22, 0.22, 0.22]);
    expect(op(1)).toEqual([1, 0.22, 0.22]);
  });

  it('uses the picked sex in the age mix, ranked by the picked age group', () => {
    const o = ageMixOption(two, null, 'light', true, 2, 'female') as unknown as Opt;
    expect(o.yAxis.data).toEqual(['A', 'B']);
    expect(o.series.map((s) => (s.data[1] as Bar).value)).toEqual([5, 5, 5]);
    expect(o.series.map((s) => (s.data[0] as Bar).itemStyle.opacity)).toEqual([0.2, 0.2, 1]);
  });
});

describe('provinceRateOption', () => {
  const rows = [{ name: 'Kigali City', count: 30, base: 100 }, { name: 'Eastern Province', count: 10, base: 200 }];
  const opts = { centreText: '13.3%', centreSub: 'NEET rate', countLabel: 'NEET youth', rateLabel: 'NEET rate', baseLabel: 'Youth' };
  it('sizes slices by the count and gives each province its rate in the legend', () => {
    const o = provinceRateOption(rows, 'light', 'all', opts) as { series: { data: { name: string; value: number }[] }[]; legend: { formatter: (n: string) => string }; title: { text: string } };
    expect(o.series[0].data.map((d) => [d.name, d.value])).toEqual([['Kigali', 30], ['Eastern', 10]]);
    expect(o.legend.formatter('Kigali')).toBe('Kigali  30.0%');
    expect(o.legend.formatter('Eastern')).toBe('Eastern  5.0%');
    expect(o.title.text).toBe('13.3%');
  });
  it('puts the chosen province rate in the centre', () => {
    const o = provinceRateOption(rows, 'light', 'Eastern Province', opts) as { title: { text: string; subtext: string } };
    expect(o.title).toMatchObject({ text: '5.0%', subtext: 'Eastern' });
  });
});
