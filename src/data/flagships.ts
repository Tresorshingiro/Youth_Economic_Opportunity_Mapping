import type { Feature, FeatureCollection, MultiLineString, MultiPolygon, Point } from 'geojson';
import type { Area } from './area';
import { insideRings, outerEdges } from '../lib/pointInPolygon';

/**
 * Youth agriculture flagship sites (agriculture_flagship_project, table 29). The table has no coordinates and no
 * cells, so a site is shown as the area it names: its administrative sector, or its district when no sector is
 * given. Sites with neither are listed but not mapped. Its latitude/longitude, GPS date and source-slide fields
 * are empty or internal, and are not read.
 */
export const FLAGSHIP_TABLE = 29;

export interface Flagship {
  siteId: string;
  /** Short project code (YEPA, MYPIG…). */
  project: string;
  /** The project's full name, when the table gives it. */
  projectName: string | null;
  siteName: string | null;
  siteType: string;
  activity: string | null;
  capacity: string | null;
  areaHa: number | null;
  implementer: string | null;
  youthJobs: number | null;
  status: string | null;
  notes: string | null;
  district: string | null;
  sector: string | null;
  /** Codes matched from the names (null when the name is missing or unknown). */
  districtId: string | null;
  sectorId: string | null;
}

/** How exactly a site could be placed. */
export type Located = 'sector' | 'district' | 'none';

export const FLAGSHIP_FIELDS = [
  'objectid', 'site_id', 'project', 'f3', 'district', 'sector', 'village___site_name', 'site_type', 'commodity___activity',
  'capacity_at_site', 'capacity_unit', 'area__ha_', 'implementer___youth_group', 'youth_members___jobs_at_site', 'site_status', 'notes',
].join(',');

const text = (v: unknown) => {
  const t = String(v ?? '').trim();
  return t || null;
};
const num = (v: unknown) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
/** A place name as a key: case, spacing and a trailing "District"/"Sector" do not matter. */
export const placeKey = (s: string) => s.trim().replace(/\s+(district|sector)$/i, '').replace(/\s+/g, ' ').toUpperCase();

/** Table rows as sites, with district codes matched by name. */
export function parseFlagships(rows: Record<string, unknown>[], districtNames: Map<string, string>): Flagship[] {
  const idByName = new Map([...districtNames].map(([id, name]) => [placeKey(name), id]));
  return rows.map((r) => {
    const district = text(r.district);
    const capacity = num(r.capacity_at_site);
    const unit = text(r.capacity_unit);
    return {
      siteId: text(r.site_id) ?? String(r.objectid ?? ''),
      project: text(r.project) ?? 'Unnamed project',
      // "EMpowering" in the table: a stray second capital is a typo, not an acronym.
      projectName: text(r.f3)?.replace(/\b([A-Z])([A-Z])([a-z]{2,})/g, (_, a: string, b: string, rest: string) => a + b.toLowerCase() + rest) ?? null,
      siteName: text(r.village___site_name),
      siteType: text(r.site_type) ?? 'Flagship site',
      activity: text(r.commodity___activity),
      capacity: capacity !== null ? `${capacity.toLocaleString('en-US')}${unit ? ` ${unit}` : ''}` : null,
      areaHa: num(r.area__ha_),
      implementer: text(r.implementer___youth_group),
      youthJobs: num(r.youth_members___jobs_at_site),
      status: text(r.site_status),
      notes: text(r.notes),
      district,
      sector: text(r.sector),
      districtId: district ? idByName.get(placeKey(district)) ?? null : null,
      sectorId: null,
    };
  });
}

export const located = (f: Flagship): Located => (f.sectorId ? 'sector' : f.districtId ? 'district' : 'none');

/** The sectors to look up: one per district and sector name. */
export function sectorLookups(sites: Flagship[]): { districtId: string; sector: string }[] {
  const seen = new Map<string, { districtId: string; sector: string }>();
  for (const s of sites) if (s.districtId && s.sector) seen.set(`${s.districtId}|${placeKey(s.sector)}`, { districtId: s.districtId, sector: s.sector });
  return [...seen.values()];
}

export const sectorLookupKey = (districtId: string, sector: string) => `${districtId}|${placeKey(sector)}`;

const ringArea = (r: number[][]) => Math.abs(r.reduce((a, p, i) => a + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;

/** The centroid of one ring, or null for a degenerate one. */
function ringCentroid(ring: number[][]): [number, number] | null {
  let cx = 0;
  let cy = 0;
  let a2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % ring.length];
    const c = x0 * y1 - x1 * y0;
    a2 += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
  }
  return a2 === 0 ? null : [cx / (3 * a2), cy / (3 * a2)];
}

/** A spot inside a district: the centre of its largest ring, or the middle of its bounding box when that falls outside. */
export function districtCentre(rings: number[][][]): [number, number] | null {
  if (!rings.length) return null;
  const ring = [...rings].sort((a, b) => ringArea(b) - ringArea(a))[0];
  const ys = ring.map((p) => p[1]);
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const p = ringCentroid(ring);
  if (p) {
    if (insideRings(p[0], p[1], rings)) return p;
    // An odd shape (an L, a crescent): the middle of the widest stretch of a line across it.
    for (const y of [p[1], midY]) {
      const hit = widestCrossing(ring, y);
      if (hit && insideRings(hit[0], hit[1], rings)) return hit;
    }
  }
  const xs = ring.map((q) => q[0]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, midY];
}

/**
 * A spot inside an area made of many rings (a sector's villages): the middle of its extent when that lies inside,
 * otherwise the centre of the ring nearest that middle. Always inside the area, near its middle.
 */
export function interiorPoint(rings: number[][][]): [number, number] | null {
  if (!rings.length) return null;
  const pts = rings.flat();
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const mid: [number, number] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  if (insideRings(mid[0], mid[1], rings)) return mid;
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (const ring of rings) {
    const c = ringCentroid(ring);
    if (!c || !insideRings(c[0], c[1], [ring])) continue;
    const d = (c[0] - mid[0]) ** 2 + (c[1] - mid[1]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best ?? districtCentre(rings);
}

/** Where the horizontal line at `y` crosses the ring, the middle of its longest inside stretch. */
function widestCrossing(ring: number[][], y: number): [number, number] | null {
  const xs: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % ring.length];
    if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
  }
  xs.sort((a, b) => a - b);
  let best: [number, number] | null = null;
  let width = 0;
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] - xs[i] > width) {
      width = xs[i + 1] - xs[i];
      best = [(xs[i] + xs[i + 1]) / 2, y];
    }
  }
  return best;
}

/**
 * One mapped place (a sector, or a district for sites that name no sector), as its area, outline and star carry it.
 * The admin codes let the area filter run on it like on any other layer.
 */
export interface FlagshipAreaProps {
  /** "3 flagship sites · Ndego sector, Kayonza": the popup title and the name shown on hover. */
  title: string;
  /** "Ndego sector, Kayonza" or "Gisagara district". */
  place: string;
  level: 'sector' | 'district';
  /** How exact the place is, in words, for the popup. */
  precision: string;
  count: number;
  /** Youth members / jobs recorded across its sites. */
  youth_jobs: number | null;
  /** The sites, as a short HTML list for the popup (every value escaped). */
  sites_html: string;
  district_id: string;
  sector_id: string;
  /** Never known (the table names no cells or villages): a cell or village filter shows none. */
  cell_id: string;
  village_id: string;
}

export interface FlagshipSet {
  sites: Flagship[];
  /** A star per mapped place, inside it. */
  geo: FeatureCollection<Point, FlagshipAreaProps>;
  /** The places themselves: a sector's villages, or a district's outline. */
  areas: FeatureCollection<MultiPolygon, FlagshipAreaProps>;
  /** Their outer edges (a sector's inner village borders left out). */
  edges: FeatureCollection<MultiLineString, FlagshipAreaProps>;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** One line per site: name, project, what it does, status and youth involved. */
function sitesHtml(sites: Flagship[]): string {
  const items = sites.map((s) => {
    const detail = [s.activity ?? s.siteType, s.capacity, s.areaHa !== null ? `${s.areaHa.toLocaleString('en-US')} ha` : null].filter(Boolean).join(' · ');
    const meta = [s.status ?? 'Status not recorded', s.youthJobs !== null ? `${s.youthJobs.toLocaleString('en-US')} youth members / jobs` : null].filter(Boolean).join(' · ');
    return `<li style="margin:0 0 6px"><b>${esc(s.siteName ?? s.siteType)}</b><br/>` +
      `<span>${esc(s.projectName ? `${s.project}: ${s.projectName}` : s.project)}</span><br/>` +
      (detail ? `<span>${esc(detail)}</span><br/>` : '') +
      `<span style="opacity:0.75">${esc(meta)}</span></li>`;
  });
  return `<ul style="margin:4px 0 0;padding-left:16px">${items.join('')}</ul>`;
}

/**
 * Sites with their sector codes filled in, and each place that holds any: its area (the sector's village outlines,
 * or the district's outline), its outer edge, and one star inside it.
 */
export function placeFlagships(
  sites: Flagship[],
  /** Sector lookup key -> its code and village outlines. */
  sectors: Map<string, { code: string; rings: number[][][] }>,
  /** District id -> its outline. */
  districts: Map<string, number[][][]>,
): FlagshipSet {
  const placed = sites.map((s) => {
    const sec = s.districtId && s.sector ? sectors.get(sectorLookupKey(s.districtId, s.sector)) : undefined;
    return { ...s, sectorId: sec?.code ?? null };
  });

  // One place per sector code, or per district for the sites that name no (known) sector.
  const places = new Map<string, { level: 'sector' | 'district'; rings: number[][][]; members: Flagship[] }>();
  for (const s of placed) {
    const level = s.sectorId ? 'sector' : s.districtId ? 'district' : null;
    if (!level) continue;
    const key = level === 'sector' ? `s${s.sectorId}` : `d${s.districtId}`;
    const rings = level === 'sector' ? sectors.get(sectorLookupKey(s.districtId!, s.sector!))!.rings : districts.get(s.districtId!) ?? [];
    if (!rings.length) continue;
    const p = places.get(key) ?? { level, rings, members: [] };
    p.members.push(s);
    places.set(key, p);
  }

  const geo: Feature<Point, FlagshipAreaProps>[] = [];
  const areas: Feature<MultiPolygon, FlagshipAreaProps>[] = [];
  const edges: Feature<MultiLineString, FlagshipAreaProps>[] = [];
  for (const { level, rings, members } of places.values()) {
    const first = members[0];
    const place = level === 'sector' ? `${first.sector} sector, ${first.district}` : `${first.district} district`;
    const jobs = members.filter((m) => m.youthJobs !== null);
    const props: FlagshipAreaProps = {
      title: `${members.length} flagship site${members.length === 1 ? '' : 's'} · ${place}`,
      place,
      level,
      precision: level === 'sector'
        ? 'Somewhere in this sector (the table gives no cell or GPS point)'
        : 'Somewhere in this district (the table gives no sector or GPS point)',
      count: members.length,
      youth_jobs: jobs.length ? jobs.reduce((a, m) => a + m.youthJobs!, 0) : null,
      sites_html: sitesHtml(members),
      district_id: first.districtId ?? '',
      sector_id: level === 'sector' ? first.sectorId! : '',
      cell_id: '',
      village_id: '',
    };
    const at = interiorPoint(rings);
    if (at) geo.push({ type: 'Feature', geometry: { type: 'Point', coordinates: at }, properties: props });
    areas.push({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: rings.map((r) => [r]) }, properties: props });
    edges.push({ type: 'Feature', geometry: { type: 'MultiLineString', coordinates: outerEdges(rings) }, properties: props });
  }
  return {
    sites: placed,
    geo: { type: 'FeatureCollection', features: geo },
    areas: { type: 'FeatureCollection', features: areas },
    edges: { type: 'FeatureCollection', features: edges },
  };
}

/**
 * Mapped sites inside an area: by district for a province or district, by sector code for a sector; none deeper.
 * With no area, every mapped site (the ones with no place yet are listed apart, never counted twice).
 */
export function flagshipsInArea(sites: Flagship[], area: Area | null): Flagship[] {
  if (!area) return sites.filter((s) => located(s) !== 'none');
  if (area.level === 'province' || area.level === 'district') return sites.filter((s) => s.districtId && area.districtIds.includes(s.districtId));
  if (area.level === 'sector') return sites.filter((s) => s.sectorId === area.code);
  return [];
}

/** Mapped sites per district. */
export function flagshipsByDistrict(sites: Flagship[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sites) if (s.districtId) m.set(s.districtId, (m.get(s.districtId) ?? 0) + 1);
  return m;
}
