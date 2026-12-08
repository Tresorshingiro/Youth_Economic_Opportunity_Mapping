import { LAYERS } from '../config/sectors';
import type { Area } from './area';
import type { LayerStats } from './economy';

/**
 * Sites grouped per district on the Economic map: one circle per district carrying how many sites of the layers
 * on show it holds, so the national and province views stay readable. Picking a district (clicking its circle)
 * shows its sites themselves.
 */

export interface DistrictGroup {
  id: string;
  name: string;
  total: number;
  /** The layers on show with sites in this district, most first. */
  layers: { key: string; title: string; count: number }[];
}

/**
 * Whether sites are grouped per district: across Rwanda or a province, while the sites are on show (not the
 * district shading) and no field filter (a mineral) narrows them, since the per-district counts do not know it.
 */
export function groupsOn(opts: { area: Area | null; density: boolean; fieldFilter: boolean; hasStats: boolean }): boolean {
  return opts.hasStats && !opts.density && !opts.fieldFilter && (!opts.area || opts.area.level === 'province');
}

/** Sites per district for the layers on show, in the districts given (null: every district counted). */
export function districtGroups(
  stats: LayerStats[],
  shown: (key: string) => boolean,
  districtIds: string[] | null,
  names: Map<string, string>,
): DistrictGroup[] {
  const titles = new Map(LAYERS.map((l) => [l.key, l.title]));
  const used = stats.filter((s) => s.status === 'ok' && titles.has(s.key) && shown(s.key));
  const ids = districtIds ?? [...new Set(used.flatMap((s) => [...s.byDistrict.keys()]))];
  return ids
    .map((id) => {
      const layers = used
        .map((s) => ({ key: s.key, title: titles.get(s.key)!, count: s.byDistrict.get(id) ?? 0 }))
        .filter((l) => l.count > 0)
        .sort((a, b) => b.count - a.count);
      return { id, name: names.get(id) ?? id, total: layers.reduce((a, l) => a + l.count, 0), layers };
    })
    .filter((g) => g.total > 0)
    .sort((a, b) => b.total - a.total);
}

export interface Slice {
  key: string;
  label: string;
  color: string;
  count: number;
}

/**
 * A district's sites split for its ring: one slice per sub-category (a category's own tab), or per category
 * (the overview, where layers of one category share its colour), most first.
 */
export function groupSlices(group: DistrictGroup, styleOf: (layerKey: string) => { key: string; label: string; color: string }): Slice[] {
  const slices = new Map<string, Slice>();
  for (const l of group.layers) {
    const s = styleOf(l.key);
    const cur = slices.get(s.key) ?? { key: s.key, label: s.label, color: s.color, count: 0 };
    cur.count += l.count;
    slices.set(s.key, cur);
  }
  return [...slices.values()].sort((a, b) => b.count - a.count);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A sub-category's circle in a district: from 20 px for the fewest sites to 42 px for the most (by area). */
export function bubbleSize(count: number, max: number): number {
  if (max <= 0) return 20;
  return Math.round(20 + 22 * Math.sqrt(Math.max(0, count) / max));
}

/**
 * Where each of a district's circles sits, in pixels from the district's middle (x right, y up): one alone in
 * the middle, two side by side, more around a ring wide enough that neighbours never overlap. `reach` is how far
 * the group goes below the middle, so the district's name can sit under it.
 */
export function bubbleLayout(sizes: number[], gap = 3): { offsets: [number, number][]; reach: number } {
  const n = sizes.length;
  if (n === 0) return { offsets: [], reach: 0 };
  if (n === 1) return { offsets: [[0, 0]], reach: sizes[0] / 2 };
  const big = Math.max(...sizes);
  if (n === 4) {
    // A 2×2 block is tighter than a ring of four: most sites top left, then across, then down.
    const h = (big + gap) / 2;
    const offsets: [number, number][] = [[-h, h], [h, h], [-h, -h], [h, -h]];
    return { offsets, reach: Math.max(...offsets.map(([, dy], i) => -dy + sizes[i] / 2)) };
  }
  // Neighbours on the ring are 2·R·sin(π/n) apart: far enough for the two largest circles side by side.
  const radius = n === 2 ? (big + gap) / 2 : (big + gap) / (2 * Math.sin(Math.PI / n));
  const offsets = sizes.map((_, i): [number, number] => {
    // Two side by side; more clockwise from the top.
    const angle = n === 2 ? Math.PI * (1 - i) : Math.PI / 2 - (2 * Math.PI * i) / n;
    return [Math.round(radius * Math.cos(angle) * 10) / 10, Math.round(radius * Math.sin(angle) * 10) / 10];
  });
  return { offsets, reach: Math.max(...offsets.map(([, dy], i) => -dy + sizes[i] / 2)) };
}

/** One sub-category's circle as SVG: its colour, a white edge, its number in white. Drawn at twice its size for sharpness. */
export function bubbleSvg(color: string, text: string, size: number): string {
  const s = size * 2;
  const c = s / 2;
  const font = Math.max(16, Math.round(s * (text.length > 3 ? 0.3 : text.length > 2 ? 0.36 : 0.42)));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">` +
    `<circle cx="${c}" cy="${c}" r="${c - 2.5}" fill="${esc(color)}" fill-opacity="0.92" stroke="#ffffff" stroke-width="3"/>` +
    `<text x="${c}" y="${c}" text-anchor="middle" dominant-baseline="central" font-family="Inter, system-ui, sans-serif" ` +
    `font-weight="700" font-size="${font}" fill="#ffffff" stroke="rgba(0,0,0,0.35)" stroke-width="2" paint-order="stroke">${esc(text)}</text></svg>`;
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
