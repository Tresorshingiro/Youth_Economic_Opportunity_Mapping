import { describe, expect, it } from 'vitest';
import { districtCentre, flagshipsByDistrict, flagshipsInArea, located, parseFlagships, placeFlagships, sectorLookupKey, sectorLookups } from './flagships';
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

describe('placeFlagships', () => {
  const sites = parseFlagships(ROWS, NAMES);
  const set = placeFlagships(
    sites,
    new Map([[sectorLookupKey('54', 'NDEGO'), { code: '5405', at: [30.6, -1.9] as [number, number] }]]),
    new Map([['54', [30.5, -1.95] as [number, number]], ['22', [29.8, -2.6] as [number, number]]]),
  );

  it('places a site at its sector, or its district, and leaves the rest unmapped', () => {
    expect(set.sites.map(located)).toEqual(['sector', 'district', 'district', 'none', 'none']);
    expect(set.geo.features).toHaveLength(3);
    const yepa = set.geo.features.find((f) => f.properties.project === 'YEPA')!;
    expect(yepa.geometry.coordinates).toEqual([30.6, -1.9]);
    expect(yepa.properties).toMatchObject({ sector_id: '5405', district_id: '54', location: 'Approximate: centre of Ndego sector, Kayonza' });
  });

  it('spreads sites that share a spot so each can be clicked', () => {
    const gisagara = set.geo.features.filter((f) => f.properties.district_id === '22').map((f) => f.geometry.coordinates.join());
    expect(new Set(gisagara).size).toBe(2);
  });

  it('counts sites per district and filters them by area', () => {
    expect(flagshipsByDistrict(set.sites)).toEqual(new Map([['54', 1], ['22', 2]]));
    const district = { code: '22', level: 'district', names: {}, districtIds: ['22'] } as unknown as Area;
    const sector = { code: '5405', level: 'sector', names: {}, districtIds: ['54'] } as unknown as Area;
    const cell = { code: '540501', level: 'cell', names: {}, districtIds: ['54'] } as unknown as Area;
    expect(flagshipsInArea(set.sites, district).map((s) => s.siteId)).toEqual(['EYPDEL-01', 'MYPIG-05']);
    expect(flagshipsInArea(set.sites, sector).map((s) => s.siteId)).toEqual(['YEPA-01']);
    expect(flagshipsInArea(set.sites, cell)).toEqual([]);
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
