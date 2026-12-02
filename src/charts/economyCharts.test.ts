import { describe, expect, it } from 'vitest';
import { coverageOption, cropsOption, foodBasketByDistrictOption, industryOption, layerOption, sectorOption, districtRankingOption } from './economyCharts';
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
    expect(o.series.map((s) => s.name)).toEqual(['Trade & Commerce', 'Financial Services']);
    expect(o.series[0].itemStyle?.color).toBe(SECTOR_COLORS.trade.light);
    expect(o.series[1].itemStyle?.color).toBe(SECTOR_COLORS.finance.light);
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

describe('foodBasketByDistrictOption (review #8)', () => {
  const pt = (district_id: string, area_ha?: number): Feature<Point, FoodBasketProps> => ({
    type: 'Feature', geometry: { type: 'Point', coordinates: [30, -2] }, properties: { district_id, area_ha, surveyed: true },
  });
  const names = new Map([['11', 'Nyarugenge'], ['12', 'Gasabo']]);

  it('ranks districts by number of sites and carries hectares', () => {
    const o = foodBasketByDistrictOption([pt('12', 5), pt('12', 2), pt('11', 40)], names, null, 'light') as unknown as {
      yAxis: { data: string[] }; series: { data: { value: number; hectares: number }[] }[];
    };
    expect(o.yAxis.data).toEqual(['Gasabo', 'Nyarugenge']);
    expect(o.series[0].data[0]).toMatchObject({ value: 2, hectares: 7 });
    expect(o.series[0].data[1]).toMatchObject({ value: 1, hectares: 40 });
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
