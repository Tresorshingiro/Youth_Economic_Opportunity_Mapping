import type { FeatureCollection, Point } from 'geojson';
import type { DistrictShape } from './pointInPolygon';

/** Feature services, reached only through this app's own proxy. */
export const SERVICES = {
  youth: '/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/5',
  opportunities: '/api/portal/srv/rest/services/Hosted/Youth_Opportunities/FeatureServer',
} as const;

export function layerUrl(path: string): string {
  return new URL(path, location.origin).href;
}

/** The GeoHub session is gone (token expired, revoked, or never present). */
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

/** No single GeoHub call may hold the page longer than this. */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * GET an ArcGIS REST endpoint as JSON. ArcGIS reports most failures as HTTP 200
 * with an `error` body, so the body is inspected as well as the status.
 */
export async function arcgisJson<T>(url: string, params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams({ ...params, f: 'json' });
  const res = await fetch(`${url}?${qs}`, { credentials: 'same-origin', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (res.status === 401) expired();
  const body = (await res.json().catch(() => ({}))) as { error?: { code?: number; message?: string } | string };
  if (body && typeof body.error === 'object' && body.error) {
    if (body.error.code === 498 || body.error.code === 499) expired();
    throw new Error(body.error.message || 'GeoHub request failed');
  }
  if (!res.ok) throw new Error(typeof body.error === 'string' ? body.error : `GeoHub request failed (${res.status})`);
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
export async function countByDistrictName(layer: string, names: Map<string, string>): Promise<Map<string, number>> {
  const idOf = new Map([...names].map(([id, name]) => [name.trim().toUpperCase(), id]));
  const page = await arcgisJson<QueryResponse>(`${layer}/query`, {
    where: '1=1',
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

export interface FoodBasketProps {
  siteid?: string;
  site_name?: string;
  district_id: string;
  sector?: string;
  cell?: string;
  village?: string;
  area_ha?: number;
  seasons?: string[];
  crops_a?: string[];
  crops_b?: string[];
  crops_c?: string[];
  other_crops?: string;
  management?: string;
  irrigation?: string;
  infra?: string;
  terraces?: string;
  post_harvesting?: string;
  site_location?: string;
  surveyed: boolean;
}

export type FoodBasket = FeatureCollection<Point, FoodBasketProps> & { generatedFrom?: string };

export async function fetchFoodBasket(): Promise<FoodBasket> {
  const res = await fetch('/api/data/food-basket', { credentials: 'same-origin' });
  if (res.status === 401) expired();
  if (!res.ok) throw new Error(`Food basket snapshot unavailable (${res.status})`);
  return (await res.json()) as FoodBasket;
}
