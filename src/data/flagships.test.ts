import { describe, expect, it } from 'vitest';
import { districtCentre, interiorPoint, flagshipsByDistrict, flagshipsInArea, located, parseFlagships, placeFlagships, sectorLookupKey, sectorLookups } from './flagships';
import type { Area } from './area';

const NAMES = new Map([['54', 'Kayonza'], ['22', 'Gisagara'], ['52', 'Nyagatare']]);
const ROWS = [
  { objectid: 1, site_id: 'YEPA-01', project: 'YEPA', district: 'Kayonza', sector: 'Ndego', village___site_name: 'YEPA pilot site, Ndego',
    site_type: 'Production hub', commodity___activity: 'Greenhouse tomato', area__ha_: 7, youth_members___jobs_at_site: 400, site_status: 'Land secured', latitude: '', longitude: '' },
  { objectid: 2, site_id: 'EYPDEL-01', project: 'EYPDEL', district: 'Gisagara', sector: '', site_type: 'Poultry hub (layers)', capacity_at_site: 5000, capacity_unit: 'layers', site_status: 'Planned' },
  { objectid: 9, site_id: 'MYPIG-05', project: 'MYPIG', district: 'Gisagara', sector: '', site_type: 'Pig farming hub', site_status: 'Planned' },
  { objectid: 17, site_id: 'SEED-01', project: 'SEED-HUB', district: '', sector: '', village___site_name: 'Potato seed hub (location to confirm)', site_type: 'Seed production hub' },
  { objectid: 24, site_id: 'HYDRO-01', project: 'HYDRO-FODDER', district: 'Kibondo', site_type: 'Hydroponic fodder unit' },
];

describe('parseFlagships', () => {
  const sites = parseFlagships(ROWS, NAMES);

  it('reads each row as a site and matches its district by name', () => {
    expect(sites.map((s) => s.districtId)).toEqual(['54', '22', '22', null, null]);
    expect(sites[1].capacity).toBe('5,000 layers');
    expect(sites[0]).toMatchObject({ siteName: 'YEPA pilot site, Ndego', areaHa: 7, youthJobs: 400, status: 'Land secured' });
  });

  it('asks for each named sector once', () => {
    expect(sectorLookups(sites)).toEqual([{ districtId: '54', sector: 'Ndego' }]);
  });
});

const square = (x: number, y: number, s = 1) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];

describe('placeFlagships', () => {
  const sites = parseFlagships(ROWS, NAMES);
  // Ndego: two neighbouring villages; Kayonza and Gisagara: one square each.
  const set = placeFlagships(
    sites,
    new Map([[sectorLookupKey('54', 'NDEGO'), { code: '5405', rings: [square(10, 0), square(11, 0)] }]]),
    new Map([['54', [square(10, 0, 4)]], ['22', [square(0, 0, 2)]]]),
  );

  it('shows each site as its sector, or its district, and leaves the rest unmapped', () => {
    expect(set.sites.map(located)).toEqual(['sector', 'district', 'district', 'none', 'none']);
    expect(set.areas.features.map((f) => [f.properties.level, f.properties.count])).toEqual([['sector', 1], ['district', 2]]);
    const ndego = set.areas.features[0].properties;
    expect(ndego).toMatchObject({ place: 'Ndego sector, Kayonza', sector_id: '5405', district_id: '54', title: '1 flagship site · Ndego sector, Kayonza', youth_jobs: 400 });
    expect(ndego.sites_html).toContain('YEPA pilot site, Ndego');
  });

  it('puts one star per place, inside it, instead of one per site', () => {
    expect(set.geo.features).toHaveLength(2);
    const [x, y] = set.geo.features[0].geometry.coordinates;
    expect(x >= 10 && x <= 12 && y >= 0 && y <= 1).toBe(true);
    expect(set.geo.features[1].properties).toMatchObject({ count: 2, title: '2 flagship sites · Gisagara district', sector_id: '' });
  });

  it('draws a sector by its outer edge, without the borders between its villages', () => {
    const edges = set.edges.features[0].geometry.coordinates;
    // Two unit squares share one edge: 8 edges in all, 6 on the outside.
    expect(edges).toHaveLength(6);
    expect(edges.some((e) => e.every((p) => p[0] === 11))).toBe(false);
  });

  it('escapes table text in the popup list', () => {
    const odd = parseFlagships([{ site_id: 'X', project: 'P', district: 'Gisagara', village___site_name: '<b>x</b>' }], NAMES);
    const html = placeFlagships(odd, new Map(), new Map([['22', [square(0, 0)]]])).areas.features[0].properties.sites_html;
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('counts sites per district and filters them by area', () => {
    expect(flagshipsByDistrict(set.sites)).toEqual(new Map([['54', 1], ['22', 2]]));
    const district = { code: '22', level: 'district', names: {}, districtIds: ['22'] } as unknown as Area;
    const sector = { code: '5405', level: 'sector', names: {}, districtIds: ['54'] } as unknown as Area;
    const cell = { code: '540501', level: 'cell', names: {}, districtIds: ['54'] } as unknown as Area;
    expect(flagshipsInArea(set.sites, district).map((s) => s.siteId)).toEqual(['EYPDEL-01', 'MYPIG-05']);
    expect(flagshipsInArea(set.sites, sector).map((s) => s.siteId)).toEqual(['YEPA-01']);
    expect(flagshipsInArea(set.sites, cell)).toEqual([]);
    // Nationally: the mapped sites only (the unplaced ones are listed apart, so never counted twice).
    expect(flagshipsInArea(set.sites, null).map((s) => s.siteId)).toEqual(['YEPA-01', 'EYPDEL-01', 'MYPIG-05']);
  });
});

describe('interiorPoint', () => {
  it('stays inside a C-shaped sector whose extent middle is outside it', () => {
    const rings = [square(0, 0), square(1, 0), square(2, 0), square(0, 1), square(0, 2), square(1, 2), square(2, 2)];
    const [x, y] = interiorPoint(rings)!;
    expect(x > 1 && x < 3 && y > 1 && y < 2).toBe(false);
    expect(rings.some((r) => x >= r[0][0] && x <= r[0][0] + 1 && y >= r[0][1] && y <= r[0][1] + 1)).toBe(true);
  });
});

describe('districtCentre', () => {
  it('finds a point inside an L-shaped district', () => {
    const L = [[[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4], [0, 0]]];
    const [x, y] = districtCentre(L)!;
    const inside = (x >= 0 && x <= 4 && y >= 0 && y <= 1) || (x >= 0 && x <= 1 && y >= 0 && y <= 4);
    expect(inside).toBe(true);
  });
});
