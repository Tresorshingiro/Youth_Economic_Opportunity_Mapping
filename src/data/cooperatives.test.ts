import { describe, expect, it } from 'vitest';
import { activityKind, buildCoopSet, coopsByDistrict, coopsInArea, parseCooperatives, sectorKey, summarizeCoops } from './cooperatives';
import type { Area } from './area';
import type { DistrictShape } from '../lib/pointInPolygon';

const sq = (x: number, y: number, s = 1) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
const DISTRICTS: DistrictShape[] = [
  { id: '52', name: 'Nyagatare', rings: [sq(0, 0, 2)] },
  { id: '36', name: 'Nyamasheke', rings: [sq(5, 0, 2)] },
  { id: '21', name: 'Nyanza', rings: [sq(10, 0, 2)] },
];
const CODES = new Map([
  [sectorKey('Nyagatare', 'Gatunda'), '5204'],
  [sectorKey('Nyamasheke', 'Bushekeri'), '3602'],
  [sectorKey('Nyanza', 'Kibilizi'), '2104'],
]);
const ROWS = [
  { objectid: 2, district: 'Nyagatare', sector: 'GATUNDA', cooperative: 'COCELPGA', specific_activity: 'Aquaculture', total_current_members: 18, current_males: 2, current_females: 16, year_of_creation: 2010, comments: 'Irakora', x: 0.5, y: 0.5 },
  // A trailing space in the sector, "Ririma"-style spelling (r for l), and no position.
  { objectid: 430, district: 'Nyanza', sector: 'Kibirizi ', cooperative: 'ABARIKUMWE', specific_activity: 'Bee keeping', total_current_members: 30, current_males: 20, current_females: 10 },
  // District written "5" and no position: placed by its sector, a name only one district has.
  { objectid: 185, district: '5', sector: 'Bushekeri', cooperative: 'COOPABU', specific_activity: 'Beekeeping', total_current_members: 54, current_males: 40, current_females: 14 },
  // A real cooperative with no name (it has a district, an activity and members).
  { objectid: 24, district: 'Nyagatare', sector: 'Gatunda', cooperative: null, specific_activity: 'Aquaculture', total_current_members: 30, x: 1.5, y: 1.5 },
  // Subtotal rows: no district, a number for a name, members summed.
  { objectid: 80, district: null, cooperative: '79', comments: '79', total_current_members: 3071, current_males: 1847, current_females: 1183 },
  { objectid: 83, district: '', cooperative: '2', total_current_members: 74 },
];

describe('activityKind', () => {
  it('folds the many spellings into a few kinds', () => {
    expect(['Bee keeping', 'Beekeeping', 'cattle farming', 'COW MEAT FARMING', 'MCC', 'Aquaculture', 'Fishing', 'Goats and pig farming', 'Health care promotion', '31', '']
      .map(activityKind)).toEqual(['Beekeeping', 'Beekeeping', 'Cattle', 'Cattle', 'Milk collection', 'Fish farming', 'Fishing', 'Mixed livestock', 'Other', 'Not recorded', 'Not recorded']);
  });
});

describe('parseCooperatives', () => {
  const coops = parseCooperatives(ROWS, DISTRICTS, CODES);

  it('drops the subtotal rows, which would count members three times over, but keeps a nameless cooperative', () => {
    expect(coops.map((c) => c.name)).toEqual(['COCELPGA', 'ABARIKUMWE', 'COOPABU', 'Unnamed cooperative']);
    expect(summarizeCoops(coops)).toMatchObject({ count: 4, members: 132, men: 62, women: 40 });
  });

  it('matches districts and sectors by name, despite spaces and r/l spellings, and a bad district by its sector', () => {
    expect(coops.map((c) => [c.districtId, c.sectorId])).toEqual([['52', '5204'], ['21', '2104'], ['36', '3602'], ['52', '5204']]);
    expect(coops[2].district).toBe('Nyamasheke');
    expect(coops[0]).toMatchObject({ sector: 'Gatunda', activity: 'Fish farming', active: true, at: [0.5, 0.5] });
  });

  it('counts every cooperative per district, and maps only those with a position', () => {
    expect(coopsByDistrict(coops)).toEqual(new Map([['52', 2], ['21', 1], ['36', 1]]));
    const set = buildCoopSet(coops);
    expect(set.geo.features.map((f) => f.properties.objectid)).toEqual([2, 24]);
    expect(Object.keys(set.geo.features[0].properties)).not.toContain('chairperson');
  });

  it('filters by area: district, sector code, and position inside a cell', () => {
    const district = { code: '52', level: 'district', districtIds: ['52'] } as unknown as Area;
    const sector = { code: '2104', level: 'sector', districtIds: ['21'] } as unknown as Area;
    const cell = { code: '520401', level: 'cell', districtIds: ['52'] } as unknown as Area;
    expect(coopsInArea(coops, district).map((c) => c.id)).toEqual([2, 24]);
    expect(coopsInArea(coops, sector).map((c) => c.id)).toEqual([430]);
    expect(coopsInArea(coops, cell, [sq(0, 0)]).map((c) => c.id)).toEqual([2]);
    expect(coopsInArea(coops, cell, [sq(1, 1)]).map((c) => c.id)).toEqual([24]);
    expect(coopsInArea(coops, cell, [sq(0.6, 0.6, 0.2)])).toEqual([]);
  });
});
