import type { Feature, FeatureCollection, Point } from 'geojson';
import type { Area } from './area';
import { insideRings } from '../lib/pointInPolygon';

/**
 * Youth agriculture flagship sites (agriculture_flagship_project, a table). The table has no coordinates,
 * so a site is placed at the centre of its administrative sector, or of its district when no sector is given;
 * sites with neither are listed but not mapped. Its latitude/longitude, GPS date and source-slide fields are
 * empty or internal, and are not read.
 */
export interface Flagship {
  siteId: string;
  project: string;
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
  'objectid', 'site_id', 'project', 'district', 'sector', 'village___site_name', 'site_type', 'commodity___activity',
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

/** A spot inside a district: the centre of its largest ring, or the middle of its bounding box when that falls outside. */
export function districtCentre(rings: number[][][]): [number, number] | null {
  if (!rings.length) return null;
  const area = (r: number[][]) => Math.abs(r.reduce((a, p, i) => a + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;
  const ring = [...rings].sort((a, b) => area(b) - area(a))[0];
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
  const ys = ring.map((p) => p[1]);
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  if (a2 !== 0) {
    const p: [number, number] = [cx / (3 * a2), cy / (3 * a2)];
    if (insideRings(p[0], p[1], rings)) return p;
    // An odd shape (an L, a crescent): the middle of the widest stretch of a line across it.
    for (const y of [p[1], midY]) {
      const hit = widestCrossing(ring, y);
      if (hit && insideRings(hit[0], hit[1], rings)) return hit;
    }
  }
  const xs = ring.map((p) => p[0]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, midY];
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

/** Properties of a mapped site, as its popup and the area filter read them. */
export interface FlagshipProps {
  site_name: string;
  project: string;
  site_type: string;
  activity: string;
  capacity: string;
  area_ha: number | null;
  implementer: string;
  youth_jobs: number | null;
  status: string;
  location: string;
  notes: string;
  district_id: string;
  sector_id: string;
  /** Never known (sites are placed by sector at most): a cell or village filter shows none. */
  cell_id: string;
  village_id: string;
}

export interface FlagshipSet {
  sites: Flagship[];
  geo: FeatureCollection<Point, FlagshipProps>;
}

/** Spread of sites that share a spot, in degrees (about 1.5 km), so each marker can be clicked. */
const SPREAD = 0.014;

/**
 * Sites with their sector codes filled in, and a point for each one that can be placed. Sites sharing a spot
 * are set in a small circle around it.
 */
export function placeFlagships(
  sites: Flagship[],
  sectors: Map<string, { code: string; at: [number, number] }>,
  districts: Map<string, [number, number]>,
): FlagshipSet {
  const placed = sites.map((s) => {
    const sec = s.districtId && s.sector ? sectors.get(sectorLookupKey(s.districtId, s.sector)) : undefined;
    const site: Flagship = { ...s, sectorId: sec?.code ?? null };
    const at = sec?.at ?? (s.districtId ? districts.get(s.districtId) : undefined) ?? null;
    return { site, at };
  });
  const groups = new Map<string, number[]>();
  placed.forEach((p, i) => {
    if (!p.at) return;
    const k = p.at.map((v) => v.toFixed(5)).join(',');
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  const features: Feature<Point, FlagshipProps>[] = [];
  for (const members of groups.values()) {
    members.forEach((i, j) => {
      const { site, at } = placed[i];
      const angle = (2 * Math.PI * j) / members.length;
      const r = members.length > 1 ? SPREAD : 0;
      const where = site.sectorId ? `${site.sector} sector, ${site.district}` : `${site.district} district`;
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [at![0] + r * Math.cos(angle), at![1] + r * Math.sin(angle)] },
        properties: {
          site_name: site.siteName ?? `${site.project} · ${site.siteType}`,
          project: site.project,
          site_type: site.siteType,
          activity: site.activity ?? '',
          capacity: site.capacity ?? '',
          area_ha: site.areaHa,
          implementer: site.implementer ?? '',
          youth_jobs: site.youthJobs,
          status: site.status ?? 'Not recorded',
          location: `Approximate: centre of ${where}`,
          notes: site.notes ?? '',
          district_id: site.districtId ?? '',
          sector_id: site.sectorId ?? '',
          cell_id: '',
          village_id: '',
        },
      });
    });
  }
  return { sites: placed.map((p) => p.site), geo: { type: 'FeatureCollection', features } };
}

/** Sites inside an area: by district for a province or district, by sector code for a sector; none deeper. */
export function flagshipsInArea(sites: Flagship[], area: Area | null): Flagship[] {
  if (!area) return sites;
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
