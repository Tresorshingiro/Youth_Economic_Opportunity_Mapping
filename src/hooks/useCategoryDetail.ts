import { useEffect, useState } from 'react';
import { LAYERS, layerPath, layerWhere, type SectorId, type WhereContext } from '../config/sectors';
import type { Area } from '../data/area';
import { AuthExpiredError, countByField } from '../lib/api';

export interface DetailGroup {
  title: string;
  /** The layer and field counted, so the map can show one value alone. */
  layer: string;
  field: string;
  rows: { value: string; count: number }[];
}

/** What each category's detail section breaks its records down by (one grouped query each). */
const DETAIL: Partial<Record<SectorId, { layer: string; field: string; title: string; tidy?: (v: string) => string }[]>> = {
  mining: [
    { layer: 'mining-sites', field: 'commodity', title: 'Mine sites by mineral' },
  ],
  trade: [{ layer: 'trade-centres', field: 'tradecat', title: 'Trade centres by type', tidy: tradeType }],
  agriculture: [{ layer: 'coffee-washing', field: 'status', title: 'Coffee washing stations by status', tidy: stationStatus }],
};

/** Coffee washing station status, spelt several ways in the source (as the map popup tidies it). */
export function stationStatus(v: string): string {
  const s = v.trim().toLowerCase();
  if (s.includes('constru')) return 'Under construction';
  if (s.includes('nctional')) return 'Functional';
  if (!s || s === 'not recorded') return 'Not recorded';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Trade centre type, spelt several ways ("With Market", "Withouth market"…): one spelling each. */
export function tradeType(v: string): string {
  const s = v.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^withouth?\b/, 'without');
  if (!s || s === 'not recorded') return 'Not recorded';
  if (s === 'without') return 'Without market';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Merges values that tidy to the same label, most first. */
function tidyRows(rows: { value: string; count: number }[], tidy?: (v: string) => string) {
  if (!tidy) return rows;
  const m = new Map<string, number>();
  for (const r of rows) m.set(tidy(r.value), (m.get(tidy(r.value)) ?? 0) + r.count);
  return [...m].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
}

const cache = new Map<string, Promise<DetailGroup[]>>();

/** The category's own breakdowns for the area (minerals, trade centre types, station status…); none for most categories. */
export function useCategoryDetail(cat: SectorId, area: Area | null, ctx: WhereContext): { groups: DetailGroup[]; loading: boolean } {
  const specs = DETAIL[cat] ?? [];
  const wheres = specs.map((s) => layerWhere(LAYERS.find((l) => l.key === s.layer)!, area, ctx));
  const key = `${cat}|${wheres.join('|')}`;
  const [state, setState] = useState<{ key: string; groups: DetailGroup[] } | null>(null);

  useEffect(() => {
    if (!specs.length) return;
    let live = true;
    let p = cache.get(key);
    if (!p) {
      p = Promise.all(specs.map(async (s, i) => {
        const def = LAYERS.find((l) => l.key === s.layer)!;
        const rows = await countByField(layerPath(def), s.field, wheres[i]).catch((e) => {
          if (e instanceof AuthExpiredError) throw e;
          return [];
        });
        return { title: s.title, layer: s.layer, field: s.field, rows: tidyRows(rows, s.tidy) };
      }));
      cache.set(key, p);
      p.catch(() => cache.delete(key));
    }
    p.then((groups) => live && setState({ key, groups })).catch(() => live && setState({ key, groups: [] }));
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!specs.length) return { groups: [], loading: false };
  return state?.key === key ? { groups: state.groups, loading: false } : { groups: [], loading: true };
}
