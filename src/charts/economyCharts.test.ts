import { describe, expect, it } from 'vitest';
import { coverageOption, cropHectaresOption, cropsOption, foodBasketTreemapOption, industryOption, layerOption, sectorOption, districtRankingOption } from './economyCharts';
import { hectaresByDistrict } from '../data/foodBasket';
import { SECTOR_COLORS } from '../theme';
import type { SectorId } from '../config/sectors';
import type { FoodBasketProps } from '../lib/api';
import type { Feature, Point } from 'geojson';

type Series = { name: string; itemStyle?: { color: string }; data: unknown[] };

describe('districtRankingOption', () => {
  const top = [
    { id: '12', name: 'Gasabo', total: 30, bySector: { trade: 10, finance: 20, tourism: 0 } as Record<SectorId, number> },
    { id: '11', name: 'Nyarugenge', total: 5, bySector: { trade: 5, finance: 0, tourism: 0 } as Record<SectorId, number> },
  ];
  it('has one series per active sector, in that sector colour', () => {
    const o = districtRankingOption(top, ['trade', 'finance'], null, 'light') as unknown as { series: Series[] };
    expect(o.series.map((s) => s.name).slice(0, 2)).toEqual(['Trade & Commerce', 'Financial Services']);
    expect(o.series[0].itemStyle?.color).toBe(SECTOR_COLORS.trade.light);
    expect(o.series[1].itemStyle?.color).toBe(SECTOR_COLORS.finance.light);
  });
  it('labels each bar with its district total over the categories shown', () => {
    const o = districtRankingOption(top, ['trade', 'finance'], null, 'light') as unknown as { series: (Series & { label: { formatter: (p: { dataIndex: number }) => string } })[] };
    expect(o.series.map((s) => s.name)).toEqual(['Trade & Commerce', 'Financial Services', 'Total']);
    const label = o.series[2].label.formatter;
    expect([label({ dataIndex: 0 }), label({ dataIndex: 1 })]).toEqual(['30', '5']);
  });
});

describe('coverageOption', () => {
  const coverage = [
    { key: 'banks', title: 'Bank branches', districtsWithData: 20, of: 30, hasDataInSelected: false },
    { key: 'hotels', title: 'Hotels', districtsWithData: 24, of: 30, hasDataInSelected: true },
  ];
  it('says plainly when the selected district has no records for a layer', () => {
    expect(JSON.stringify(coverageOption(coverage, 'Nyamasheke', 'light'))).toContain('No records mapped in Nyamasheke');
  });
  it('does not claim missing records without a selection', () => {
    const none = coverage.map((c) => ({ ...c, hasDataInSelected: null }));
    expect(JSON.stringify(coverageOption(none, null, 'light'))).not.toContain('No records mapped');
  });
});

describe('sectorOption / layerOption', () => {
  it('lists sectors by label', () => {
    const o = sectorOption([{ id: 'finance', count: 3 }], 'light') as unknown as { yAxis: { data: string[] } };
    expect(o.yAxis.data).toEqual(['Financial Services']);
  });
  it('lists layers by title', () => {
    const o = layerOption([{ key: 'banks', title: 'Bank branches', sector: 'finance', count: 3 }], 'light') as unknown as { yAxis: { data: string[] } };
    expect(o.yAxis.data).toEqual(['Bank branches']);
  });
});

describe('industryOption', () => {
  it('counts industries per category and sums employees', () => {
    const o = industryOption(
      [
        { category: 'Cereals', employee: 10 },
        { category: 'Cereals', employee: 5 },
        { category: 'Dairy', employee: null },
      ],
      'light',
    ) as unknown as { yAxis: { data: string[] }; series: { data: { value: number; employees: number }[] }[] };
    expect(o.yAxis.data).toEqual(['Cereals', 'Dairy']);
    expect(o.series[0].data[0]).toMatchObject({ value: 2, employees: 15 });
  });
});

describe('foodBasketTreemapOption', () => {
  const pt = (district_id: string, area_ha?: number): Feature<Point, FoodBasketProps> => ({
    type: 'Feature', geometry: { type: 'Point', coordinates: [30, -2] }, properties: { district_id, area_ha, surveyed: true },
  });
  const districts = [
    { id: '11', name: 'Nyarugenge', province: 'Kigali City' },
    { id: '12', name: 'Gasabo', province: 'Kigali City' },
    { id: '13', name: 'Kicukiro', province: 'Kigali City' },
    { id: '21', name: 'Nyanza', province: 'Southern' },
  ];
  type Node = { name: string; value: number; id?: string; itemStyle: { opacity?: number; color: string }; children?: Node[] };
  const nodes = (o: unknown) => (o as { series: { type: string; data: Node[] }[] }).series[0];

  it('groups districts with area under their province, largest first, and leaves out districts with none', () => {
    const rows = hectaresByDistrict([pt('12', 5), pt('12', 2), pt('11', 40), pt('12'), pt('21', 3), pt('31', 99)], districts);
    const s = nodes(foodBasketTreemapOption(rows, null, 'light'));
    expect(s.type).toBe('treemap');
    const sum = (p: Node) => p.children!.reduce((a, d) => a + d.value, 0);
    expect(s.data.map((p) => [p.name, sum(p)])).toEqual([['Kigali City', 47], ['Southern', 3]]);
    expect(s.data[0].children!.map((d) => [d.name, d.value])).toEqual([['Nyarugenge', 40], ['Gasabo', 7]]);
  });

  it('shades bigger areas darker and dims every district but the picked one', () => {
    const rows = hectaresByDistrict([pt('12', 5), pt('11', 40)], districts);
    const [kigali] = nodes(foodBasketTreemapOption(rows, '12', 'light')).data;
    const [nyarugenge, gasabo] = kigali.children!;
    expect(nyarugenge.itemStyle.color).not.toBe(gasabo.itemStyle.color);
    expect([nyarugenge.itemStyle.opacity, gasabo.itemStyle.opacity]).toEqual([0.45, 1]);
  });

  it('gives province headers a plain label, and light boxes dark text, in both modes', () => {
    const rows = hectaresByDistrict([pt('11', 3), pt('12', 12), pt('13', 25), pt('21', 48)], districts);
    for (const mode of ['light', 'dark'] as const) {
      const o = foodBasketTreemapOption(rows, null, mode) as unknown as {
        series: { levels: { upperLabel?: { formatter: (p: { name: string; value: number }) => string } }[]; data: (Node & { children: (Node & { label: { color: string } })[] })[] }[];
      };
      expect(o.series[0].levels[1].upperLabel!.formatter({ name: 'Eastern Province', value: 151_300 })).toBe('Eastern Province  ·  151.3k ha');
      for (const d of o.series[0].data.flatMap((p) => p.children)) {
        // White text only on the two darkest light-mode greens; never on a light green.
        const light = ['#bbf7d0', '#86efac', '#4ade80'].includes(d.itemStyle.color);
        if (mode === 'light' && light) expect(d.label.color).not.toBe('#ffffff');
      }
    }
  });
});

describe('hectaresByDistrict', () => {
  it('totals area and counts sites per district, keeping districts with none', () => {
    const pt = (district_id: string, area_ha?: number): Feature<Point, FoodBasketProps> => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: [30, -2] }, properties: { district_id, area_ha, surveyed: true },
    });
    const rows = hectaresByDistrict([pt('12', 5), pt('12'), pt('11', 1)], [
      { id: '11', name: 'Nyarugenge', province: 'Kigali City' }, { id: '12', name: 'Gasabo', province: 'Kigali City' }, { id: '13', name: 'Kicukiro', province: 'Kigali City' },
    ]);
    expect(rows.map((r) => [r.name, r.ha, r.sites, r.measured])).toEqual([['Gasabo', 5, 2, 1], ['Nyarugenge', 1, 1, 1], ['Kicukiro', 0, 0, 0]]);
  });
});

describe('cropHectaresOption', () => {
  const site = (area_ha: number | undefined, a: string[], b: string[] = []): Feature<Point, FoodBasketProps> => ({
    type: 'Feature', geometry: { type: 'Point', coordinates: [30, -2] }, properties: { district_id: '11', area_ha, crops_a: a, crops_b: b, surveyed: true },
  });

  it('is a crop × season heatmap of the area of the sites growing each crop, largest first', () => {
    const o = cropHectaresOption([site(10, ['Maize', 'Beans'], ['Beans']), site(4, ['Rice']), site(undefined, ['Rice'])], 'light') as unknown as {
      xAxis: { data: string[] }; yAxis: { data: string[] }; series: { type: string; data: { value: [number, number, number] }[] }[];
    };
    // Beans 10 (A) + 10 (B) = 20, Maize 10, Rice 4 (the site with no area adds nothing).
    expect(o.series[0].type).toBe('heatmap');
    expect(o.xAxis.data).toEqual(['Season A', 'Season B', 'Season C']);
    expect(o.yAxis.data).toEqual(['Beans', 'Maize', 'Rice']);
    const cell = (x: number, y: number) => o.series[0].data.find((d) => d.value[0] === x && d.value[1] === y)!.value[2];
    expect([cell(0, 0), cell(1, 0), cell(2, 0)]).toEqual([10, 10, 0]);
    expect([cell(0, 1), cell(0, 2)]).toEqual([10, 4]);
  });

  it('leaves out crops with no area recorded', () => {
    const o = cropHectaresOption([site(undefined, ['Wheat']), site(3, ['Maize'])], 'light') as unknown as { yAxis: { data: string[] } };
    expect(o.yAxis.data).toEqual(['Maize']);
  });
});

describe('cropsOption', () => {
  const site = (district_id: string, a: string[], b: string[]): Feature<Point, FoodBasketProps> => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [30, -2] },
    properties: { district_id, crops_a: a, crops_b: b, surveyed: true },
  });
  const sites = [site('11', ['Maize', 'Beans'], ['Beans']), site('12', ['Maize'], []), site('12', ['Rice'], ['Rice'])];

  it('counts sites growing each crop per season, most common first', () => {
    const o = cropsOption(sites, null, 'light') as unknown as { yAxis: { data: string[] }; series: Series[] };
    expect(o.yAxis.data[0]).toBe('Maize');
    expect(o.series.map((s) => s.name)).toEqual(['Season A', 'Season B', 'Season C']);
  });

  it('filters to the selected district', () => {
    const o = cropsOption(sites, '11', 'light') as unknown as { yAxis: { data: string[] } };
    expect(o.yAxis.data).not.toContain('Rice');
  });
});
