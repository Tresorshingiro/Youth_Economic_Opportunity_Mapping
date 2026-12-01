/**
 * Pure transforms that turn the food basket CSV into a PII-free GeoJSON snapshot.
 * Only the fields named in buildProperties() are ever written out.
 */

const CROPS = {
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

export const CODED_FIELDS = ['management', 'irrigation', 'infra', 'terraces', 'post_harvesting', 'site_location'];

const list = (s) =>
  String(s ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

export function deriveDistrictId(row) {
  const m = /^(\d{2})\d*$/.exec(String(row.sector_id ?? '').trim());
  return m ? m[1] : null;
}

export function normaliseSeasons(s) {
  return [...new Set(list(s).map((x) => x.toUpperCase()))].sort();
}

export function translateCrops(s) {
  return list(s).map((c) => CROPS[c] ?? c);
}

export function labelCode(field, value, codes) {
  const parts = list(value);
  if (!parts.length) return null;
  const lookup = codes?.[field] ?? {};
  return parts.map((c) => lookup[c] ?? `Code ${c}`).join(', ');
}

const num = (s) => {
  const n = Number(String(s ?? '').trim());
  return String(s ?? '').trim() !== '' && Number.isFinite(n) ? n : null;
};

const round6 = (n) => Math.round(n * 1e6) / 1e6;

/** Even-odd ray casting over all rings, so holes are excluded. */
function inRings(pt, rings) {
  const [x, y] = pt;
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** District id whose boundary contains the point, or null. */
export function districtAt(pt, boundaries) {
  for (const b of boundaries ?? []) if (inRings(pt, b.rings)) return String(b.id);
  return null;
}

/** Drop null, empty-string and empty-array values to keep the snapshot small. */
function compactProps(obj) {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)),
  );
}

/**
 * District name and province are omitted on purpose: the client looks them up
 * from district_id, which also avoids the CSV's inconsistent spellings.
 */
export function toFeature(row, codes, boundaries = []) {
  if (String(row.todelete ?? '').trim().toLowerCase() === 'yes') return null;
  const x = num(row.x_long);
  const y = num(row.y_lat);
  if (x === null || y === null) return null;
  const coordinates = [round6(x), round6(y)];

  const seasons = normaliseSeasons(row.seasons);
  const crops_a = translateCrops(row.crops_season_a);
  const crops_b = translateCrops(row.crops_season_b);
  const crops_c = translateCrops(row.crops_season_c);
  const coded = Object.fromEntries(CODED_FIELDS.map((f) => [f, labelCode(f, row[f], codes)]));

  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: compactProps({
      siteid: row.siteid || null,
      site_name: row.site_name || null,
      district_id: deriveDistrictId(row) ?? districtAt(coordinates, boundaries),
      sector: row.sectors || null,
      cell: row.cells || null,
      village: row.villages || null,
      area_ha: num(row.area_ha),
      seasons,
      crops_a,
      crops_b,
      crops_c,
      other_crops: row.other_crops || null,
      ...coded,
      surveyed: seasons.length > 0 || Boolean(coded.management) || crops_a.length + crops_b.length + crops_c.length > 0,
    }),
  };
}

export function buildCollection(rows, codes, knownDistrictIds, boundaries = []) {
  const features = [];
  const unknown = new Set();
  let dropped = 0;
  for (const row of rows) {
    const f = toFeature(row, codes, boundaries);
    if (!f) {
      dropped += 1;
      continue;
    }
    if (!f.properties.district_id || !knownDistrictIds.has(f.properties.district_id)) {
      unknown.add(row.district || `(sector_id ${row.sector_id || 'blank'})`);
    }
    features.push(f);
  }
  return {
    collection: { type: 'FeatureCollection', features },
    report: { kept: features.length, dropped, unknownDistricts: [...unknown].sort() },
  };
}
