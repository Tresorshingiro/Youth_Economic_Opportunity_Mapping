/**
 * Administrative areas, identified by their code. Rwanda's codes nest: a village code (8 digits)
 * starts with its cell's (6), which starts with its sector's (4), its district's (2) and its province's (1).
 * So one code says both which place it is and at which level.
 */

export type AreaLevel = 'province' | 'district' | 'sector' | 'cell' | 'village';

const LEVEL_BY_LENGTH: Record<number, AreaLevel> = { 1: 'province', 2: 'district', 4: 'sector', 6: 'cell', 8: 'village' };
export const LEVELS: AreaLevel[] = ['province', 'district', 'sector', 'cell', 'village'];
export const CODE_LENGTH: Record<AreaLevel, number> = { province: 1, district: 2, sector: 4, cell: 6, village: 8 };

export const isAreaCode = (code: unknown): code is string =>
  typeof code === 'string' && /^\d+$/.test(code) && code.length in LEVEL_BY_LENGTH && !/^0/.test(code);

export function areaLevel(code: string): AreaLevel {
  if (!isAreaCode(code)) throw new Error(`Invalid area code: ${code}`);
  return LEVEL_BY_LENGTH[code.length];
}

/** The code of `code`'s parent at `level`, e.g. the district of a cell. */
export const ancestor = (code: string, level: AreaLevel) => code.slice(0, CODE_LENGTH[level]);

export const PROVINCES: { code: string; name: string }[] = [
  { code: '1', name: 'City of Kigali' },
  { code: '2', name: 'Southern Province' },
  { code: '3', name: 'Western Province' },
  { code: '4', name: 'Northern Province' },
  { code: '5', name: 'Eastern Province' },
];

/** One sector, cell or village of a district, from the village boundaries. */
export interface AdminUnit {
  code: string;
  name: string;
}

/** A district's sectors, cells and villages. */
export interface DistrictUnits {
  sectors: AdminUnit[];
  cells: AdminUnit[];
  villages: AdminUnit[];
}

/** Sectors, cells and villages of a district from village rows (`village_id` plus the names above it). */
export function unitsFromVillages(rows: Record<string, unknown>[]): DistrictUnits {
  const sectors = new Map<string, string>();
  const cells = new Map<string, string>();
  const villages = new Map<string, string>();
  for (const r of rows) {
    const id = String(r.village_id ?? '').trim();
    if (!/^\d{8}$/.test(id)) continue;
    sectors.set(id.slice(0, 4), String(r.sector ?? '').trim());
    cells.set(id.slice(0, 6), String(r.cell ?? '').trim());
    villages.set(id, String(r.village ?? '').trim());
  }
  const list = (m: Map<string, string>) =>
    [...m].map(([code, name]) => ({ code, name: name || code })).sort((a, b) => a.name.localeCompare(b.name));
  return { sectors: list(sectors), cells: list(cells), villages: list(villages) };
}

/** A picked area with the names of it and every level above it. */
export interface Area {
  code: string;
  level: AreaLevel;
  names: Partial<Record<AreaLevel, string>>;
  /** The districts the area lies in: a province's, or the one district of anything smaller. */
  districtIds: string[];
}

/** Everything known about a code, or null while names it needs are still loading. */
export function describeArea(
  code: string | null,
  districts: { id: string; name: string }[],
  units: DistrictUnits | null,
): Area | null {
  if (!code || !isAreaCode(code)) return null;
  const level = areaLevel(code);
  const province = PROVINCES.find((p) => p.code === code[0]);
  if (!province) return null;
  const names: Area['names'] = { province: province.name };
  if (level === 'province') {
    return { code, level, names, districtIds: districts.filter((d) => d.id.startsWith(code)).map((d) => d.id) };
  }
  const district = districts.find((d) => d.id === code.slice(0, 2));
  if (!district) return null;
  names.district = district.name;
  for (const l of ['sector', 'cell', 'village'] as const) {
    if (CODE_LENGTH[l] > code.length) break;
    const unit = units?.[`${l}s`].find((u) => u.code === ancestor(code, l));
    if (!unit) return null;
    names[l] = unit.name;
  }
  return { code, level, names, districtIds: [district.id] };
}

/** "Kiyovu cell, Nyarugenge sector" — the area and the level above it. */
export function areaLabel(area: Area | null): string {
  if (!area) return 'Rwanda';
  const n = area.names;
  switch (area.level) {
    case 'province': return n.province!;
    case 'district': return n.district!;
    case 'sector': return `${n.sector} sector, ${n.district}`;
    case 'cell': return `${n.cell} cell, ${n.sector} sector`;
    case 'village': return `${n.village} village, ${n.cell} cell`;
  }
}

/** Short name for pills and chart titles: "Kiyovu cell". */
export function areaShortLabel(area: Area | null): string {
  if (!area) return 'Rwanda';
  const name = area.names[area.level]!;
  return area.level === 'province' || area.level === 'district' ? name : `${name} ${area.level}`;
}
