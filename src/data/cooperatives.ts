import type { Feature, FeatureCollection, Point } from 'geojson';
import type { Area } from './area';
import { districtOfPoint, insideRings, type DistrictShape } from '../lib/pointInPolygon';

/**
 * Agriculture cooperatives (Hosted/Agriculture_Cooperatives, layer 0): 671 rows, almost all livestock (cattle,
 * fish, bees, pigs, poultry, milk collection). Read once and cleaned here, because the layer as published:
 *
 * - holds 23 subtotal rows (no district, a number for a name, members summed): they are dropped, or members
 *   would be counted three times over;
 * - has a point geometry shifted by up to 9 km (60 of 641 points fall in another district or outside Rwanda),
 *   while its own x/y fields fall in the named district every time: the map uses x/y;
 * - spells sector names with stray spaces and r/l variants (Ririma for Rilima): matched on a folded key.
 *
 * Chairperson names, phone numbers and bank balances are personal or sensitive: never read.
 */
export const COOP_FIELDS = [
  'objectid', 'district', 'sector', 'cooperative', 'economic_sector_animal', 'specific_activity', 'year_of_creation',
  'total_current_members', 'current_males', 'current_females', 'comments', 'x', 'y',
].join(',');

export interface Cooperative {
  id: number;
  name: string;
  /** One of ACTIVITIES (the raw text folded into a few kinds). */
  activity: string;
  members: number | null;
  men: number | null;
  women: number | null;
  founded: number | null;
  /** Recorded as working ("Irakora"). */
  active: boolean;
  district: string;
  sector: string;
  districtId: string | null;
  sectorId: string | null;
  /** Position from the x/y fields (WGS84), or null when the row has none. */
  at: [number, number] | null;
}

/** Activities in a stable order (their colours and the chart follow it). */
export const ACTIVITIES = [
  'Cattle', 'Fish farming', 'Fishing', 'Beekeeping', 'Pigs', 'Poultry', 'Milk collection', 'Goats', 'Sheep', 'Silk',
  'Mixed livestock', 'Other', 'Not recorded',
] as const;

const KINDS: [RegExp, string][] = [
  [/cattle|cow/, 'Cattle'],
  [/aqua/, 'Fish farming'],
  [/fish/, 'Fishing'],
  [/bee|api/, 'Beekeeping'],
  [/pig/, 'Pigs'],
  [/poult|chicken|rabbit/, 'Poultry'],
  [/\bmcc\b|milk/, 'Milk collection'],
  [/goat/, 'Goats'],
  [/sheep/, 'Sheep'],
  [/silk|seri/, 'Silk'],
];

/** The raw activity ("Bee keeping", "cattle farming", "Goats and pig farming") as one kind. */
export function activityKind(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s || /^\d+$/.test(s)) return 'Not recorded';
  // "Fishing and pigs" names two kinds: mixed.
  const found = new Set(KINDS.filter(([re]) => re.test(s)).map(([, k]) => k));
  if (found.size === 1) return [...found][0];
  if (found.size > 1) return 'Mixed livestock';
  return 'Other';
}

/** A place name as a matching key: case, spaces and the r/l spelling variants of Kinyarwanda do not matter. */
export const foldName = (s: unknown) => String(s ?? '').trim().replace(/\s+/g, ' ').toUpperCase().replace(/L/g, 'R');
export const sectorKey = (district: unknown, sector: unknown) => `${foldName(district)}|${foldName(sector)}`;

const num = (v: unknown) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
/** Trimmed, with runs of spaces closed up ("KUNDA  AMAFI  YACU" -> "KUNDA AMAFI YACU"). */
const text = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');

/**
 * A subtotal row: no district, or a bare number where the name goes. (Four real cooperatives have no name: kept,
 * as "Unnamed cooperative". COOPABU's district is written "5": kept, and placed by its sector, Bushekeri.)
 */
const isSubtotal = (r: Record<string, unknown>) => !text(r.district) || /^\d+$/.test(text(r.cooperative));

/**
 * Rows as cooperatives: subtotals dropped, the district matched by name (or, for a name that is no district, by
 * the x/y position, then by a sector name only one district has), the sector code matched by district and sector name.
 */
export function parseCooperatives(
  rows: Record<string, unknown>[],
  districts: DistrictShape[],
  /** sectorKey(district, sector) -> 4-digit sector code. */
  sectorCodes: Map<string, string>,
): Cooperative[] {
  const idByName = new Map(districts.map((d) => [foldName(d.name), d.id]));
  const nameById = new Map(districts.map((d) => [d.id, d.name ?? '']));
  // Sector name alone -> its codes (several when districts share the name).
  const bySectorName = new Map<string, string[]>();
  for (const [key, code] of sectorCodes) {
    const name = key.slice(key.indexOf('|') + 1);
    bySectorName.set(name, [...(bySectorName.get(name) ?? []), code]);
  }
  return rows.filter((r) => !isSubtotal(r)).map((r) => {
    const x = num(r.x);
    const y = num(r.y);
    const at: [number, number] | null = x && y ? [x, y] : null;
    const sector = text(r.sector);
    const onlySector = bySectorName.get(foldName(sector));
    const districtId = idByName.get(foldName(r.district))
      ?? (at ? districtOfPoint(at[0], at[1], districts) : null)
      ?? (onlySector?.length === 1 ? onlySector[0].slice(0, 2) : null);
    const district = districtId ? nameById.get(districtId) ?? text(r.district) : text(r.district);
    const code = districtId ? sectorCodes.get(sectorKey(district, sector)) : undefined;
    const comment = text(r.comments).toUpperCase();
    return {
      id: Number(r.objectid),
      name: text(r.cooperative) || 'Unnamed cooperative',
      activity: activityKind(r.specific_activity),
      members: num(r.total_current_members),
      men: num(r.current_males),
      women: num(r.current_females),
      founded: num(r.year_of_creation),
      active: comment.startsWith('IRAKORA'),
      district,
      sector: sector ? sector.charAt(0).toUpperCase() + sector.slice(1).toLowerCase() : '',
      districtId,
      sectorId: code && districtId && code.startsWith(districtId) ? code : null,
      at,
    };
  });
}

/** Properties of a mapped cooperative, as its popup and the area filter read them. */
export interface CoopProps {
  objectid: number;
  name: string;
  activity: string;
  members: number | null;
  men: number | null;
  women: number | null;
  founded: number | null;
  status: string;
  district: string;
  sector: string;
  district_id: string;
  sector_id: string;
  /** Not in the layer: a cell or village is filtered by location (the points in its outline). */
  cell_id: string;
  village_id: string;
}

export interface CoopSet {
  coops: Cooperative[];
  /** One point per cooperative that has a position. */
  geo: FeatureCollection<Point, CoopProps>;
}

export function buildCoopSet(coops: Cooperative[]): CoopSet {
  const features: Feature<Point, CoopProps>[] = coops.filter((c) => c.at).map((c) => ({
    type: 'Feature',
    id: c.id,
    geometry: { type: 'Point', coordinates: c.at! },
    properties: {
      objectid: c.id,
      name: c.name,
      activity: c.activity,
      members: c.members,
      men: c.men,
      women: c.women,
      founded: c.founded,
      status: c.active ? 'Working' : 'Not recorded',
      district: c.district,
      sector: c.sector,
      district_id: c.districtId ?? '',
      sector_id: c.sectorId ?? '',
      cell_id: '',
      village_id: '',
    },
  }));
  return { coops, geo: { type: 'FeatureCollection', features } };
}

/**
 * Cooperatives inside an area: by district for a province or district, by sector code for a sector, and by
 * position inside the area's outline for a cell or village (those without a position cannot be placed there).
 */
export function coopsInArea(coops: Cooperative[], area: Area | null, rings: number[][][] | null = null): Cooperative[] {
  if (!area) return coops;
  if (area.level === 'province' || area.level === 'district') return coops.filter((c) => c.districtId && area.districtIds.includes(c.districtId));
  if (area.level === 'sector') return coops.filter((c) => c.sectorId === area.code);
  if (!rings) return [];
  return coops.filter((c) => c.at && c.sectorId === area.code.slice(0, 4) && insideRings(c.at[0], c.at[1], rings));
}

export function coopsByDistrict(coops: Cooperative[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of coops) if (c.districtId) m.set(c.districtId, (m.get(c.districtId) ?? 0) + 1);
  return m;
}

export interface CoopSummary {
  count: number;
  members: number;
  men: number;
  women: number;
  /** Cooperatives (and members) per activity, most first. */
  byActivity: { value: string; count: number; members: number }[];
}

/**
 * Totals for a set of cooperatives. Men and women are summed as recorded; in about one row in thirteen they do
 * not add up to the members total, so the shares use men + women, not the total.
 */
export function summarizeCoops(coops: Cooperative[]): CoopSummary {
  const by = new Map<string, { count: number; members: number }>();
  for (const c of coops) {
    const e = by.get(c.activity) ?? { count: 0, members: 0 };
    e.count += 1;
    e.members += c.members ?? 0;
    by.set(c.activity, e);
  }
  return {
    count: coops.length,
    members: coops.reduce((a, c) => a + (c.members ?? 0), 0),
    men: coops.reduce((a, c) => a + (c.men ?? 0), 0),
    women: coops.reduce((a, c) => a + (c.women ?? 0), 0),
    byActivity: [...by].map(([value, e]) => ({ value, ...e }))
      .sort((a, b) => b.count - a.count || ACTIVITIES.indexOf(a.value as never) - ACTIVITIES.indexOf(b.value as never)),
  };
}
