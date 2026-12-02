import { describe, expect, it } from 'vitest';
import { basketOutlineWhere, basketPointWhere, outerEdges } from './areaFocus';
import { FOOD_BASKET_WHERE } from '../lib/api';

const area = (code: string, level: 'province' | 'district' | 'sector' | 'cell' | 'village') => ({ code, level, names: {}, districtIds: [code.slice(0, 2)] });

describe('outerEdges', () => {
  it('drops the edge two neighbouring villages share and keeps the outside', () => {
    const left = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    const right = [[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]];
    const edges = outerEdges([left, right]);
    expect(edges).toHaveLength(6);
    const shared = edges.some(([a, b]) => a[0] === 1 && b[0] === 1);
    expect(shared).toBe(false);
  });
});

describe('food basket area filters', () => {
  it('goes by district for a province or district, by village code below', () => {
    expect(basketOutlineWhere(null)).toBe(FOOD_BASKET_WHERE);
    expect(basketOutlineWhere(area('2', 'province'))).toBe(`(${FOOD_BASKET_WHERE}) AND sector_id LIKE '2%'`);
    expect(basketOutlineWhere(area('2101', 'sector'))).toBe(`(${FOOD_BASKET_WHERE}) AND village_id LIKE '2101%'`);
    expect(basketPointWhere(area('21', 'district'))).toBe("district_id = '21'");
    expect(basketPointWhere(area('210101', 'cell'))).toBe("village_id LIKE '210101%'");
  });

  it('rejects an invalid code', () => {
    expect(() => basketPointWhere(area("21' OR '1'='1", 'district'))).toThrow();
  });
});
