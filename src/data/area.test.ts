import { describe, expect, it } from 'vitest';
import { ancestor, areaLabel, areaLevel, areaShortLabel, describeArea, isAreaCode, unitsFromVillages } from './area';
import { parseAreaParam } from '../hooks/useArea';

const districts = [{ id: '11', name: 'Nyarugenge' }, { id: '12', name: 'Gasabo' }, { id: '21', name: 'Nyanza' }];
const units = unitsFromVillages([
  { village_id: '11010101', sector: 'Gitega', cell: 'Akabahizi', village: 'Gihanga' },
  { village_id: '11010102', sector: 'Gitega', cell: 'Akabahizi', village: 'Iterambere' },
  { village_id: '11020301', sector: 'Kanyinya', cell: 'Nyamweru', village: 'Bweramvura' },
  { village_id: 'bad', sector: 'X', cell: 'Y', village: 'Z' },
]);

describe('area codes', () => {
  it('accepts province, district, sector, cell and village codes only', () => {
    for (const c of ['1', '11', '1101', '110101', '11010101']) expect(isAreaCode(c), c).toBe(true);
    for (const c of ['', '0', '111', '01', '11a', "1' OR 1=1", null, 12]) expect(isAreaCode(c), String(c)).toBe(false);
  });

  it('names the level of a code and its ancestors', () => {
    expect(areaLevel('110101')).toBe('cell');
    expect(ancestor('11010102', 'sector')).toBe('1101');
  });

  it('reads ?area= and the older ?district=, ignoring anything invalid', () => {
    expect(parseAreaParam('area=1101')).toBe('1101');
    expect(parseAreaParam('district=12')).toBe('12');
    expect(parseAreaParam('area=12%27')).toBeNull();
  });
});

describe('unitsFromVillages', () => {
  it('derives sectors and cells from the village codes, sorted by name', () => {
    expect(units.sectors).toEqual([{ code: '1101', name: 'Gitega' }, { code: '1102', name: 'Kanyinya' }]);
    expect(units.cells.map((c) => c.code)).toEqual(['110101', '110203']);
    expect(units.villages).toHaveLength(3);
  });
});

describe('describeArea', () => {
  it('lists a province’s districts', () => {
    expect(describeArea('1', districts, null)).toMatchObject({ level: 'province', districtIds: ['11', '12'] });
  });

  it('names every level above a village once its district is loaded', () => {
    expect(describeArea('11010102', districts, null)).toBeNull();
    const a = describeArea('11010102', districts, units)!;
    expect(a.names).toEqual({ province: 'City of Kigali', district: 'Nyarugenge', sector: 'Gitega', cell: 'Akabahizi', village: 'Iterambere' });
    expect(a.districtIds).toEqual(['11']);
    expect(areaLabel(a)).toBe('Iterambere village, Akabahizi cell');
    expect(areaShortLabel(a)).toBe('Iterambere village');
  });

  it('labels all of Rwanda when nothing is picked', () => {
    expect(areaLabel(null)).toBe('Rwanda');
    expect(describeArea(null, districts, units)).toBeNull();
  });
});
