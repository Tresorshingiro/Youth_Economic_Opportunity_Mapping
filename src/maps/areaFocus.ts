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

/** The outer edge of a set of village outlines (kept with the other geometry helpers, re-exported for the map). */
export { outerEdges } from '../lib/pointInPolygon';
