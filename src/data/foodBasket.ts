import type { Feature, Point } from 'geojson';
import type { FoodBasket, FoodBasketProps } from '../lib/api';
import { districtOfPoint, type DistrictShape } from '../lib/pointInPolygon';

/** Kinyarwanda crop names in the survey, in English. */
const CROPS: Record<string, string> = {
  Ibishyimbo: 'Beans',
  Ibigori: 'Maize',
  Ibirayi: 'Irish potato',
  Imyumbati: 'Cassava',
  Urutoki: 'Banana',
  Imboga: 'Vegetables',
  Ingano: 'Wheat',
  Umuceri: 'Rice',
  Imyembe: 'Mango',
  Avoca: 'Avocado',
  Soya: 'Soybean',
};

const list = (s: unknown) =>
  String(s ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

const text = (s: unknown) => {
  const t = String(s ?? '').trim();
  return t || undefined;
};

const num = (s: unknown) => {
  if (s === null || s === undefined || String(s).trim() === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};

export const translateCrops = (s: unknown) => list(s).map((c) => CROPS[c] ?? c);
export const normaliseSeasons = (s: unknown) => [...new Set(list(s).map((x) => x.toUpperCase()))].sort();

/** The district is the first two digits of the admin sector code (the service's district_id is empty). */
export function districtFromSector(sectorId: unknown): string | null {
  const m = /^(\d{2})\d*$/.exec(String(sectorId ?? '').trim());
  return m ? m[1] : null;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Food basket sites as points (the service stores their outlines; x_long / y_lat is each site's centre),
 * placed in a district by their admin codes, or by location when the codes are missing.
 */
export function buildFoodBasket(rows: Record<string, unknown>[], shapes: DistrictShape[] = []): FoodBasket {
  const features: Feature<Point, FoodBasketProps>[] = [];
  let updated = 0;
  for (const r of rows) {
    const x = num(r.x_long);
    const y = num(r.y_lat);
    if (x === undefined || y === undefined) continue;
    const edited = num(r.last_edited_date);
    if (edited) updated = Math.max(updated, edited);
    const district = text(r.district_id) ?? districtFromSector(r.sector_id) ?? districtOfPoint(x, y, shapes);
    if (!district) continue;
    const seasons = normaliseSeasons(r.seasons);
    const crops_a = translateCrops(r.crops_season_a);
    const crops_b = translateCrops(r.crops_season_b);
    const crops_c = translateCrops(r.crops_season_c);
    const managed_by = text(r.management_name);
    const props: FoodBasketProps = {
      district_id: district,
      siteid: text(r.siteid),
      site_name: text(r.site_name),
      sector: text(r.sectors),
      cell: text(r.cells),
      village: text(r.villages),
      village_id: /^\d{8}$/.test(String(r.village_id ?? '').trim()) ? String(r.village_id).trim() : undefined,
      area_ha: num(r.area_ha),
      seasons,
      crops_a,
      crops_b,
      crops_c,
      other_crops: text(r.other_crops),
      managed_by,
      surveyed: seasons.length > 0 || !!managed_by || crops_a.length + crops_b.length + crops_c.length > 0,
    };
    features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [round6(x), round6(y)] }, properties: props });
  }
  return { type: 'FeatureCollection', features, updated: updated ? new Date(updated).toISOString().slice(0, 10) : undefined };
}

/** A site's recorded area in hectares, or 0 when none was recorded. */
export function siteHa(s: Feature<Point, FoodBasketProps>): number {
  const ha = Number(s.properties.area_ha);
  return Number.isFinite(ha) && ha > 0 ? ha : 0;
}

export interface DistrictHectares {
  id: string;
  name: string;
  province: string;
  /** Total recorded area of its sites. */
  ha: number;
  /** Its sites, and how many of them have an area recorded. */
  sites: number;
  measured: number;
}

/** Food basket hectares for each district given (none recorded: 0), largest first. */
export function hectaresByDistrict(
  sites: Feature<Point, FoodBasketProps>[],
  districts: { id: string; name: string; province: string }[],
): DistrictHectares[] {
  const by = new Map(districts.map((d) => [d.id, { ...d, ha: 0, sites: 0, measured: 0 }]));
  for (const s of sites) {
    const e = by.get(s.properties.district_id);
    if (!e) continue;
    const ha = siteHa(s);
    e.sites += 1;
    e.ha += ha;
    if (ha > 0) e.measured += 1;
  }
  return [...by.values()].sort((a, b) => b.ha - a.ha || a.name.localeCompare(b.name));
}

/**
 * GeoJSON text for the map layer. GeoJSONLayer cannot hold list attributes, so
 * lists become readable text, and each site gets a survey status so sites
 * without survey answers say so instead of showing an empty popup.
 */
export function toMapGeoJson(fb: FoodBasket): string {
  return JSON.stringify({
    type: 'FeatureCollection',
    features: fb.features.map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        ...Object.fromEntries(Object.entries(f.properties).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v])),
        survey_status: f.properties.surveyed ? 'Surveyed' : 'Not surveyed',
        // Always present, so the map layer knows the field (it reads the fields from the data) and can filter on it.
        village_id: f.properties.village_id ?? '',
      },
    })),
  });
}
