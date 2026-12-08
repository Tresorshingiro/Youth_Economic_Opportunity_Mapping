import type { FeatureCollection, Point } from 'geojson';
import { insideRings, type DistrictShape } from './pointInPolygon';
import { districtCentre } from '../data/flagships';
import { EXTRA_SERVICES } from '../config/sectors';
import { SERVICES_ROOT, currentToken } from './portal';

/** Feature services on the GeoHub server, read with the signed-in user's token. */
export const SERVICES = {
  youth: `${SERVICES_ROOT}/Hosted/youth_district/FeatureServer/5`,
  opportunities: `${SERVICES_ROOT}/Hosted/Youth_Opportunities/FeatureServer`,
  /** District labour force indicators 2025 (a table: NEET, unemployment, participation, earnings). */
  /** Youth NEET rate per district, LFS 2025 (a table naming districts, no codes): the NEET map's source. */
  districtNeet: `${SERVICES_ROOT}/Hosted/neet_district_2025/FeatureServer/0`,
  districtLabour: `${SERVICES_ROOT}/Hosted/District_Labour_Force_Indicators_2025/FeatureServer/2`,
  /** NISR district table: youth unemployment, employment and participation 2025, and education completed. */
  nisr: `${SERVICES_ROOT}/Hosted/Rwanda_Districts_Population_From_NISR/FeatureServer/2`,
};

/** A layer's full address (paths are already absolute; a relative one is taken from this page). */
export function layerUrl(path: string): string {
  return new URL(path, location.origin).href;
}

/** The portal session is gone (token expired, revoked, or never present). */
export class AuthExpiredError extends Error {
  constructor(message = 'Your session expired') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

let onExpired: (() => void) | null = null;

/** Registered by the auth layer so any data call can send the user back to sign-in. */
export function setAuthExpiredHandler(fn: (() => void) | null): void {
  onExpired = fn;
}

/** Tell the auth layer the session is gone (used by data calls and the map interceptor). */
export function notifyAuthExpired(): void {
  onExpired?.();
}

function expired(): never {
  notifyAuthExpired();
  throw new AuthExpiredError();
}

/** No single data call may hold the page longer than this. */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * GET an ArcGIS REST endpoint as JSON. ArcGIS reports most failures as HTTP 200
 * with an `error` body, so the body is inspected as well as the status.
 */
export async function arcgisJson<T>(url: string, params: Record<string, string>, method: 'GET' | 'POST' = 'GET'): Promise<T> {
  const token = currentToken();
  if (!token) expired();
  const qs = new URLSearchParams({ ...params, f: 'json', token });
  // POST for long requests (an area's outline as the query geometry), which also keeps the token out of the address.
  const res = method === 'POST'
    ? await fetch(url, {
      method: 'POST',
      body: qs,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    : await fetch(`${url}?${qs}`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (res.status === 401) expired();
  const body = (await res.json().catch(() => ({}))) as { error?: { code?: number; message?: string } | string };
  if (body && typeof body.error === 'object' && body.error) {
    if (body.error.code === 498 || body.error.code === 499) expired();
    throw new Error(body.error.message || 'Data request failed');
  }
  if (!res.ok) throw new Error(typeof body.error === 'string' ? body.error : `Data request failed (${res.status})`);
  return body as T;
}

interface QueryResponse {
  features?: { attributes: Record<string, unknown> }[];
  exceededTransferLimit?: boolean;
}

/** All attribute rows of a layer, following server-side paging. */
export async function queryAll(layer: string, where = '1=1', outFields = '*'): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (;;) {
    const page = await arcgisJson<QueryResponse>(`${layer}/query`, {
      where,
      outFields,
      returnGeometry: 'false',
      resultOffset: String(rows.length),
    });
    const features = page.features ?? [];
    rows.push(...features.map((f) => f.attributes));
    if (!page.exceededTransferLimit || features.length === 0) return rows;
  }
}

/** Feature count per district_id, computed by the server. */
export async function countByDistrict(layer: string, where = '1=1'): Promise<Map<string, number>> {
  const page = await arcgisJson<QueryResponse>(`${layer}/query`, {
    where,
    groupByFieldsForStatistics: 'district_id',
    outStatistics: JSON.stringify([{ statisticType: 'count', onStatisticField: 'objectid', outStatisticFieldName: 'n' }]),
  });
  const out = new Map<string, number>();
  for (const f of page.features ?? []) {
    const id = f.attributes.district_id;
    if (id === null || id === undefined || id === '') continue;
    out.set(String(id), Number(f.attributes.n) || 0);
  }
  return out;
}

/**
 * Feature count per district for a layer that stores only the district name
 * (FDA industries). Names are matched case-insensitively; unknown names are dropped.
 */
export async function countByDistrictName(layer: string, names: Map<string, string>, where = '1=1'): Promise<Map<string, number>> {
  const idOf = new Map([...names].map(([id, name]) => [name.trim().toUpperCase(), id]));
  const page = await arcgisJson<QueryResponse>(`${layer}/query`, {
    where,
    groupByFieldsForStatistics: 'district',
    outStatistics: JSON.stringify([{ statisticType: 'count', onStatisticField: 'objectid', outStatisticFieldName: 'n' }]),
  });
  const out = new Map<string, number>();
  for (const f of page.features ?? []) {
    const id = idOf.get(String(f.attributes.district ?? '').trim().toUpperCase());
    if (id) out.set(id, (out.get(id) ?? 0) + (Number(f.attributes.n) || 0));
  }
  return out;
}

/** Records per value of one field (blank values together as "Not recorded"), most first. */
export async function countByField(layer: string, field: string, where = '1=1'): Promise<{ value: string; count: number }[]> {
  if (!/^\w+$/.test(field)) throw new Error(`Invalid field: ${field}`);
  const page = await arcgisJson<QueryResponse>(`${layer}/query`, {
    where,
    groupByFieldsForStatistics: field,
    outStatistics: JSON.stringify([{ statisticType: 'count', onStatisticField: 'objectid', outStatisticFieldName: 'n' }]),
  }, where.length > 1500 ? 'POST' : 'GET');
  const out = new Map<string, number>();
  for (const f of page.features ?? []) {
    const value = String(f.attributes[field] ?? '').trim() || 'Not recorded';
    out.set(value, (out.get(value) ?? 0) + (Number(f.attributes.n) || 0));
  }
  return [...out].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** Simplified district outlines (WGS84) with their ids and names, for placing points that carry no district. */
export async function fetchDistrictShapes(): Promise<DistrictShape[]> {
  const page = await arcgisJson<{ features?: { attributes: Record<string, unknown>; geometry?: { rings?: number[][][] } }[] }>(
    `${SERVICES.youth}/query`,
    { where: '1=1', outFields: 'district_id,district', returnGeometry: 'true', outSR: '4326', maxAllowableOffset: '0.002' },
  );
  return (page.features ?? [])
    .filter((f) => f.geometry?.rings)
    .map((f) => ({ id: String(f.attributes.district_id), name: String(f.attributes.district ?? ''), rings: f.geometry!.rings! }));
}

let shapesOnce: Promise<DistrictShape[]> | null = null;
/** District outlines, fetched once for the maps that shade outside a picked area or group sites per district. */
export function districtShapesOnce(): Promise<DistrictShape[]> {
  if (!shapesOnce) {
    shapesOnce = fetchDistrictShapes();
    shapesOnce.catch(() => (shapesOnce = null));
  }
  return shapesOnce;
}

export interface FoodBasketProps {
  siteid?: string;
  site_name?: string;
  district_id: string;
  sector?: string;
  cell?: string;
  village?: string;
  /** 8-digit village code, when the survey recorded one (filters sites to a sector, cell or village). */
  village_id?: string;
  area_ha?: number;
  seasons?: string[];
  crops_a?: string[];
  crops_b?: string[];
  crops_c?: string[];
  other_crops?: string;
  managed_by?: string;
  surveyed: boolean;
}

/** Food basket sites as points; `updated` is the newest edit in the data (YYYY-MM-DD). */
export type FoodBasket = FeatureCollection<Point, FoodBasketProps> & { updated?: string };

/**
 * The only fields read from FoodBasketSitesJoined. The service also holds contact names, phone
 * numbers and usernames: they are never requested, so they never reach the browser.
 */
export const FOOD_BASKET_FIELDS = [
  'objectid', 'siteid', 'site_name', 'district_id', 'sector_id', 'village_id', 'sectors', 'cells', 'villages', 'area_ha', 'seasons',
  'crops_season_a', 'crops_season_b', 'crops_season_c', 'other_crops', 'management_name', 'x_long', 'y_lat', 'last_edited_date',
];
/** Rows the data team marked for deletion are left out. */
export const FOOD_BASKET_WHERE = "todelete IS NULL OR UPPER(todelete) <> 'YES'";

const VILLAGES = `${EXTRA_SERVICES.boundaries}/53`;
const prefixWhere = (code: string) => {
  if (!/^\d{1,8}$/.test(code)) throw new Error(`Invalid area code: ${code}`);
  return `village_id LIKE '${code}%'`;
};

/** A district's villages with the names of their sector and cell (about 500 rows). */
export function fetchDistrictVillages(district: string): Promise<Record<string, unknown>[]> {
  return queryAll(VILLAGES, prefixWhere(district), 'sector,cell,village,village_id');
}

/** The village outlines (WGS84) that make up an area: a sector, cell or village. */
export async function fetchAreaRings(code: string): Promise<number[][][]> {
  const rings: number[][][] = [];
  let read = 0;
  for (;;) {
    const page = await arcgisJson<{ features?: { geometry?: { rings?: number[][][] } }[]; exceededTransferLimit?: boolean }>(
      `${VILLAGES}/query`,
      // Full detail, rounded alike: neighbouring villages then share exact vertices, which lets the map trace the outer edge.
      { where: prefixWhere(code), outFields: 'village_id', returnGeometry: 'true', outSR: '4326', geometryPrecision: '6', resultOffset: String(read) },
    );
    const features = page.features ?? [];
    read += features.length;
    for (const f of features) rings.push(...(f.geometry?.rings ?? []));
    if (!page.exceededTransferLimit || !features.length) return rings;
  }
}

/**
 * An administrative sector's 4-digit code, found by its district code and name. Null when no village carries
 * that sector name in the district.
 */
export async function fetchSectorCode(districtId: string, sector: string): Promise<string | null> {
  if (!/^\d{2}$/.test(districtId) || !/^[\p{L} '-]+$/u.test(sector.trim())) return null;
  const where = `village_id LIKE '${districtId}%' AND UPPER(sector) = '${sector.trim().toUpperCase().replace(/'/g, "''")}'`;
  const first = await arcgisJson<{ features?: { attributes: Record<string, unknown> }[] }>(
    `${VILLAGES}/query`, { where, outFields: 'village_id', returnGeometry: 'false', resultRecordCount: '1' },
  );
  const code = String(first.features?.[0]?.attributes.village_id ?? '').slice(0, 4);
  return /^\d{4}$/.test(code) ? code : null;
}

/**
 * Every administrative sector's 4-digit code, keyed by keyOf(district name, sector name): one grouped query
 * over the villages (about 420 groups). A name pair whose villages carry two codes keeps the lowest.
 */
export async function fetchSectorCodes(keyOf: (district: unknown, sector: unknown) => string): Promise<Map<string, string>> {
  const page = await arcgisJson<QueryResponse>(`${VILLAGES}/query`, {
    where: '1=1',
    groupByFieldsForStatistics: 'district,sector',
    outStatistics: JSON.stringify([{ statisticType: 'min', onStatisticField: 'village_id', outStatisticFieldName: 'vmin' }]),
  });
  const out = new Map<string, string>();
  for (const f of page.features ?? []) {
    const code = String(f.attributes.vmin ?? '').slice(0, 4);
    if (/^\d{4}$/.test(code)) out.set(keyOf(f.attributes.district, f.attributes.sector), code);
  }
  return out;
}

/** Object id and position (WGS84, from the geometry) of every point record matching `where`, following paging. */
export async function fetchPointGeometries(layer: string, where = '1=1'): Promise<{ objectid: number; lon: number; lat: number }[]> {
  const out: { objectid: number; lon: number; lat: number }[] = [];
  let read = 0;
  for (;;) {
    const page = await arcgisJson<{ features?: { attributes: Record<string, unknown>; geometry?: { x: number; y: number } }[]; exceededTransferLimit?: boolean }>(
      `${layer}/query`,
      { where, outFields: 'objectid', returnGeometry: 'true', outSR: '4326', resultOffset: String(read) },
    );
    const features = page.features ?? [];
    read += features.length;
    for (const f of features) {
      if (f.geometry && Number.isFinite(f.geometry.x) && Number.isFinite(f.geometry.y)) out.push({ objectid: Number(f.attributes.objectid), lon: f.geometry.x, lat: f.geometry.y });
    }
    if (!page.exceededTransferLimit || !features.length) return out;
  }
}

/** Number of records matching `where`. */
export async function countWhere(layer: string, where: string): Promise<number> {
  const r = await arcgisJson<{ count?: number }>(`${layer}/query`, { where, returnCountOnly: 'true' }, where.length > 1500 ? 'POST' : 'GET');
  return Number(r.count) || 0;
}

/**
 * Object ids of the point (or outline) records inside an area (for layers with no admin codes that deep): the server
 * returns the points in the area's bounding box, and each is tested against the village outlines here.
 */
export async function idsInArea(layer: string, rings: number[][][], where = '1=1'): Promise<number[]> {
  if (!rings.length) return [];
  const xs = rings.flat().map((p) => p[0]);
  const ys = rings.flat().map((p) => p[1]);
  const ids: number[] = [];
  let read = 0;
  for (;;) {
    const page = await arcgisJson<{ features?: { attributes: Record<string, unknown>; geometry?: { x?: number; y?: number; rings?: number[][][] } }[]; exceededTransferLimit?: boolean }>(
      `${layer}/query`,
      {
        where,
        geometry: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].join(','),
        geometryType: 'esriGeometryEnvelope',
        inSR: '4326',
        outSR: '4326',
        spatialRel: 'esriSpatialRelIntersects',
        outFields: 'objectid',
        returnGeometry: 'true',
        resultOffset: String(read),
      },
    );
    const features = page.features ?? [];
    read += features.length;
    for (const f of features) {
      // A point, or a spot inside an outline (industrial parks): the area holds the record if it holds that spot.
      const at = f.geometry?.rings ? districtCentre(f.geometry.rings) : f.geometry && Number.isFinite(f.geometry.x) ? [f.geometry.x!, f.geometry.y!] : null;
      if (at && insideRings(at[0], at[1], rings)) ids.push(Number(f.attributes.objectid));
    }
    if (!page.exceededTransferLimit || !features.length) return ids;
  }
}

/** Every food basket site row (about 13,000, in pages of 2,000). */
export function fetchFoodBasketRows(): Promise<Record<string, unknown>[]> {
  return queryAll(`${EXTRA_SERVICES.foodBasket}/0`, FOOD_BASKET_WHERE, FOOD_BASKET_FIELDS.join(','));
}
