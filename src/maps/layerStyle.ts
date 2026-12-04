import { LAYERS, type LayerDef } from '../config/sectors';
import { SECTOR_COLORS, type Mode } from '../theme';

export type MarkerShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'star';

export interface LayerStyle {
  color: string;
  shape: MarkerShape;
}

/**
 * Hues for a category's further layers, in a fixed order. No 4+ vivid hues stay apart for every colour-vision
 * deficiency on every pair (validated with the dataviz palette script), so a layer also takes its own marker
 * shape: colour and shape together tell layers apart. The same hues serve both themes: the points sit on the
 * basemap (imagery by default) with a white ring either way, and all pass 3:1 against the dark legend card.
 */
const LAYER_HUES = ['#2563eb', '#f59e0b', '#db2777', '#0e7490', '#16a34a', '#7c3aed', '#dc2626'];
const SHAPES: MarkerShape[] = ['circle', 'square', 'diamond', 'triangle'];

const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const near = (a: string, b: string) => {
  const d = Math.abs(hue(a) - hue(b));
  return Math.min(d, 360 - d) < 30;
};

/**
 * How each layer is drawn. By category (the overview, where every category shows): the category's colour and a
 * circle. By layer (a category's own tab): the first layer keeps the category's colour, each further one takes
 * the next hue that is not close to it, and the next marker shape. Flagship sites are stars either way. The
 * colour follows the layer, never its count or rank, so a filter never repaints the others.
 */
export function layerStyle(def: LayerDef, mode: Mode, byLayer: boolean): LayerStyle {
  const base = SECTOR_COLORS[def.sector][mode];
  const star = def.source.kind === 'flagship';
  if (!byLayer) return { color: base, shape: star ? 'star' : 'circle' };
  const i = LAYERS.filter((l) => l.sector === def.sector).indexOf(def);
  const hues = categoryHues(def.sector, mode);
  return { color: hues[i % hues.length], shape: star ? 'star' : SHAPES[i % SHAPES.length] };
}

/** A category's colour first, then the layer hues that stay clear of it: the colours of its sub-categories, in order. */
export function categoryHues(sector: LayerDef['sector'], mode: Mode): string[] {
  return [SECTOR_COLORS[sector][mode], ...LAYER_HUES.filter((h) => !near(h, SECTOR_COLORS[sector].light))];
}
