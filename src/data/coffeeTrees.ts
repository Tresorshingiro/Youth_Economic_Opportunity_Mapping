/**
 * Coffee trees per administrative sector (Hosted/Coffee_trees_per_Sector, layer 0): 416 sector outlines with the
 * number of coffee trees counted in 2015 (89.7 million in all; 52 sectors have none). A context figure for the
 * Agriculture tab, never counted as opportunity sites. Tied to our districts by name.
 */
import type { Area } from './area';

export const COFFEE_TREE_FIELDS = 'district,sector,prov_engl,coffee_trees_2015';

export interface SectorTrees {
  district: string;
  sector: string;
  trees: number;
}

/** Names compared without case, spaces or a "District"/"Sector" suffix. */
export const nameKey = (v: unknown) => String(v ?? '').toUpperCase().replace(/\s+(DISTRICT|SECTOR)$/, '').replace(/\s+/g, '');

export function parseCoffeeTrees(rows: Record<string, unknown>[]): SectorTrees[] {
  return rows.flatMap((r) => {
    const raw = r.coffee_trees_2015;
    const trees = raw === null || raw === undefined || String(raw).trim() === '' ? NaN : Number(raw);
    const district = String(r.district ?? '').trim();
    const sector = String(r.sector ?? '').trim();
    return district && sector && Number.isFinite(trees) && trees >= 0 ? [{ district, sector, trees }] : [];
  });
}

export interface TreeRow {
  /** District id, or the sector name inside one district. */
  id: string;
  name: string;
  province: string;
  value: number;
}

/**
 * What the chart shows for an area: for all of Rwanda or a province, its districts' totals; for a district (or
 * anything inside one), that district's sectors. `picked` is the row to emphasise (the district or sector chosen).
 */
export function coffeeTreesFor(
  rows: SectorTrees[],
  area: Area | null,
  districts: { id: string; name: string; province: string }[],
): { level: 'district' | 'sector'; rows: TreeRow[]; total: number; picked: string | null; place: string | null } {
  const districtId = area && area.level !== 'province' ? area.districtIds[0] ?? null : null;
  if (districtId) {
    const d = districts.find((x) => x.id === districtId);
    const own = d ? rows.filter((r) => nameKey(r.district) === nameKey(d.name)) : [];
    const sectorName = area?.names.sector;
    const picked = sectorName ? own.find((r) => nameKey(r.sector) === nameKey(sectorName))?.sector ?? null : null;
    return {
      level: 'sector',
      rows: own.map((r) => ({ id: r.sector, name: r.sector, province: d?.name ?? '', value: r.trees })),
      total: own.reduce((a, r) => a + r.trees, 0),
      picked,
      place: d?.name ?? null,
    };
  }
  const scope = area ? districts.filter((d) => area.districtIds.includes(d.id)) : districts;
  const byName = new Map<string, number>();
  for (const r of rows) byName.set(nameKey(r.district), (byName.get(nameKey(r.district)) ?? 0) + r.trees);
  const out = scope.map((d) => ({ id: d.id, name: d.name, province: d.province, value: byName.get(nameKey(d.name)) ?? 0 }));
  return { level: 'district', rows: out, total: out.reduce((a, r) => a + r.value, 0), picked: null, place: null };
}
