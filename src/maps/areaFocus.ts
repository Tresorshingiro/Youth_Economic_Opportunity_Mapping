import { isAreaCode, type Area } from '../data/area';
import { FOOD_BASKET_WHERE } from '../lib/api';

/**
 * The site outlines' area filter. The service's district_id is empty, so a province or district goes by the
 * admin sector code's leading digits, and anything smaller by the village code's.
 */
export function basketOutlineWhere(area: Area | null): string {
  if (area === null) return FOOD_BASKET_WHERE;
  if (!isAreaCode(area.code)) throw new Error(`Invalid area code: ${area.code}`);
  const field = area.level === 'province' || area.level === 'district' ? 'sector_id' : 'village_id';
  return `(${FOOD_BASKET_WHERE}) AND ${field} LIKE '${area.code}%'`;
}

/** The food basket points' area filter (the points carry the district worked out for them, and the village code). */
export function basketPointWhere(area: Area | null): string {
  if (area === null) return '1=1';
  if (!isAreaCode(area.code)) throw new Error(`Invalid area code: ${area.code}`);
  if (area.level === 'province') return `district_id LIKE '${area.code}%'`;
  if (area.level === 'district') return `district_id = '${area.code}'`;
  return `village_id LIKE '${area.code}%'`;
}

/**
 * The outer edge of a set of village outlines: an edge shared by two neighbouring villages appears twice
 * and is dropped, so what is left is the area's boundary (and any hole in it).
 */
export function outerEdges(rings: number[][][]): number[][][] {
  const key = (p: number[]) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
  const seen = new Map<string, { path: number[][]; n: number }>();
  for (const ring of rings) {
    for (let i = 0; i + 1 < ring.length; i++) {
      const a = key(ring[i]);
      const b = key(ring[i + 1]);
      if (a === b) continue;
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      const e = seen.get(k);
      if (e) e.n += 1;
      else seen.set(k, { path: [ring[i], ring[i + 1]], n: 1 });
    }
  }
  return [...seen.values()].filter((e) => e.n === 1).map((e) => e.path);
}
