import { describe, expect, it } from 'vitest';
import {
  buildCollection,
  deriveDistrictId,
  districtAt,
  labelCode,
  normaliseSeasons,
  toFeature,
  translateCrops,
} from './food-basket-lib.mjs';

const row = (over = {}) => ({
  siteid: '110001',
  site_name: 'Nzove',
  x_long: '30.006106280000001',
  y_lat: '-1.941828770000000',
  province: 'City of Kigali',
  district: 'Nyarugenge',
  district_id: '',
  sectors: 'Kanyinya',
  cells: 'Nzove',
  villages: 'Ruyenzi',
  sector_id: '1102',
  cell_id: '110202',
  village_id: '11020208',
  area_ha: '1',
  seasons: 'B,A',
  crops_season_a: 'Ibigori,Ibishyimbo,Imyumbati',
  crops_season_b: 'Ibigori,Soya',
  crops_season_c: '',
  other_crops: '',
  management: '6',
  irrigation: '',
  infra: '1,2',
  terraces: '',
  post_harvesting: '',
  site_location: '1',
  contact_name: 'Munyazikwiye Patrick',
  phone: '0788609720',
  respondent_name: 'someone',
  username: 'nshimiyimana.bernard',
  creator: 'x',
  editor: 'y',
  created_user: 'z',
  last_edited_user: 'w',
  globalid: '{3E4B27B8-CB40-4DDE-989F-65BE99168446}',
  todelete: '',
  ...over,
});

const KNOWN = new Set(['11', '12', '22']);

describe('deriveDistrictId', () => {
  it('takes the first two digits of sector_id', () => expect(deriveDistrictId({ sector_id: '1102' })).toBe('11'));
  it('is null without a sector_id', () => expect(deriveDistrictId({ sector_id: '' })).toBeNull());
  it('is null when sector_id is not numeric', () => expect(deriveDistrictId({ sector_id: 'ab12' })).toBeNull());
});

describe('normaliseSeasons', () => {
  it('sorts seasons', () => expect(normaliseSeasons('B,A')).toEqual(['A', 'B']));
  it('dedupes and trims', () => expect(normaliseSeasons(' C, A ,C')).toEqual(['A', 'C']));
  it('returns an empty list for blank', () => expect(normaliseSeasons('')).toEqual([]));
});

describe('translateCrops', () => {
  it('translates Kinyarwanda crop names and passes unknown names through', () => {
    expect(translateCrops('Ibigori,Ibishyimbo,Foo')).toEqual(['Maize', 'Beans', 'Foo']);
  });
  it('covers the full crop dictionary', () => {
    expect(translateCrops('Ibirayi,Imyumbati,Urutoki,Imboga,Ingano,Umuceri,Imyembe,Avoca,Soya')).toEqual([
      'Irish potato', 'Cassava', 'Banana', 'Vegetables', 'Wheat', 'Rice', 'Mango', 'Avocado', 'Soybean',
    ]);
  });
  it('returns an empty list for blank', () => expect(translateCrops('')).toEqual([]));
});

describe('labelCode', () => {
  it('shows an unknown code as "Code N"', () => expect(labelCode('irrigation', '6', {})).toBe('Code 6'));
  it('joins multi-select codes through the lookup', () => {
    expect(labelCode('infra', '1,2', { infra: { 1: 'Store', 2: 'Shed' } })).toBe('Store, Shed');
  });
  it('is null for blank', () => expect(labelCode('infra', '', {})).toBeNull());
});

describe('toFeature', () => {
  it('drops rows marked for deletion', () => expect(toFeature(row({ todelete: 'yes' }), {})).toBeNull());

  it('never carries personal or edit-tracking fields', () => {
    const props = toFeature(row(), {}).properties;
    for (const k of ['contact_name', 'phone', 'respondent_name', 'username', 'creator', 'editor', 'created_user', 'last_edited_user', 'globalid']) {
      expect(props).not.toHaveProperty(k);
    }
    expect(JSON.stringify(props)).not.toContain('0788609720');
  });

  it('uses x_long / y_lat as numeric point geometry rounded to 6 decimals', () => {
    expect(toFeature(row(), {}).geometry).toEqual({ type: 'Point', coordinates: [30.006106, -1.941829] });
  });

  it('builds the documented properties', () => {
    const p = toFeature(row(), {}).properties;
    expect(p).toMatchObject({
      siteid: '110001',
      site_name: 'Nzove',
      district_id: '11',
      sector: 'Kanyinya',
      cell: 'Nzove',
      village: 'Ruyenzi',
      area_ha: 1,
      seasons: ['A', 'B'],
      crops_a: ['Maize', 'Beans', 'Cassava'],
      crops_b: ['Maize', 'Soybean'],
      management: 'Code 6',
      surveyed: true,
    });
  });

  it('marks a site with no survey answers as not surveyed', () => {
    const p = toFeature(row({ seasons: '', management: '', crops_season_a: '', crops_season_b: '' }), {}).properties;
    expect(p.surveyed).toBe(false);
  });

  it('drops rows without usable coordinates', () => expect(toFeature(row({ x_long: '', y_lat: '' }), {})).toBeNull());
});

describe('districtAt', () => {
  // Two unit squares side by side; the second has a hole.
  const boundaries = [
    { id: '11', rings: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] },
    { id: '12', rings: [[[1, 0], [3, 0], [3, 2], [1, 2], [1, 0]], [[2, 0.5], [2.5, 0.5], [2.5, 1], [2, 1], [2, 0.5]]] },
  ];
  it('finds the polygon containing a point', () => expect(districtAt([0.5, 0.5], boundaries)).toBe('11'));
  it('respects holes', () => expect(districtAt([2.2, 0.7], boundaries)).toBeNull());
  it('is null outside every polygon', () => expect(districtAt([9, 9], boundaries)).toBeNull());
});

describe('toFeature without admin codes', () => {
  it('falls back to the district containing the point', () => {
    const boundaries = [{ id: '22', rings: [[[29, -3], [31, -3], [31, -1], [29, -1], [29, -3]]] }];
    const p = toFeature(row({ sector_id: '', district: '' }), {}, boundaries).properties;
    expect(p.district_id).toBe('22');
  });
});

describe('compact output', () => {
  it('omits empty values and the district name (looked up from district_id)', () => {
    const p = toFeature(row({ crops_season_c: '', irrigation: '' }), {}).properties;
    expect(p).not.toHaveProperty('crops_c');
    expect(p).not.toHaveProperty('irrigation');
    expect(p).not.toHaveProperty('district');
    expect(p).not.toHaveProperty('province');
  });
});

describe('buildCollection', () => {
  it('counts kept and dropped rows', () => {
    const { collection, report } = buildCollection([row(), row({ todelete: 'yes' })], {}, KNOWN);
    expect(collection.type).toBe('FeatureCollection');
    expect(collection.features).toHaveLength(1);
    expect(report.kept).toBe(1);
    expect(report.dropped).toBe(1);
  });

  it('reports district names whose derived id is not a known district', () => {
    const { report } = buildCollection([row({ sector_id: '9901', district: 'Atlantis' })], {}, KNOWN);
    expect(report.unknownDistricts).toContain('Atlantis');
  });
});
