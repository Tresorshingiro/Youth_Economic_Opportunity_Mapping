import { districtCentre } from '../data/flagships';

/**
 * Fitting labels and symbols inside their district at the map's current zoom. A district's "room" is the
 * stretch of it across and down through a point well inside it, in screen pixels; text and circles are sized to
 * that room, so a small district (Nyarugenge) gets smaller text rather than losing its name, and nothing spills
 * into a neighbour, on screen or in an exported picture.
 */

/** Metres per degree (Web Mercator, near the equator, where Rwanda lies). */
const M_PER_DEG = 111_320;

/** The stretch of a horizontal (or vertical) line through the rings that contains the point, as [from, to]. */
function chord(rings: number[][][], at: number, along: number, horizontal: boolean): [number, number] | null {
  const hits: number[] = [];
  const [a, b] = horizontal ? [1, 0] : [0, 1];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      const q = ring[(i + 1) % ring.length];
      if ((p[a] <= at && q[a] > at) || (q[a] <= at && p[a] > at)) hits.push(p[b] + ((at - p[a]) / (q[a] - p[a])) * (q[b] - p[b]));
    }
  }
  hits.sort((x, y) => x - y);
  for (let i = 0; i + 1 < hits.length; i += 2) if (hits[i] <= along && along <= hits[i + 1]) return [hits[i], hits[i + 1]];
  return null;
}

export interface Room {
  /** Where to put the label or symbol (longitude, latitude): the middle of the district's room. */
  at: [number, number];
  /** Free width and height there, in screen pixels. */
  width: number;
  height: number;
}

/** The room in a district (WGS84 rings) at a zoom of `metersPerPx`, or null for an empty shape. */
export function districtRoom(rings: number[][][], metersPerPx: number): Room | null {
  const c = districtCentre(rings);
  if (!c || metersPerPx <= 0) return null;
  let [x, y] = c;
  // Centre across, then down, then measure across again where the label will sit.
  const across = chord(rings, y, x, true);
  if (across) x = (across[0] + across[1]) / 2;
  const down = chord(rings, x, y, false);
  if (down) y = (down[0] + down[1]) / 2;
  const across2 = chord(rings, y, x, true) ?? across;
  const toPx = (deg: number) => (deg * M_PER_DEG) / metersPerPx;
  return {
    at: [x, y],
    width: across2 ? toPx(across2[1] - across2[0]) : 0,
    height: down ? toPx(down[1] - down[0]) : 0,
  };
}

/** Bold capitals are about this wide per character, in ems (Noto Sans Bold). */
const EM_PER_CHAR = 0.68;
const LINE_HEIGHT = 1.2;

/**
 * The largest font size (px) at which the lines fit in the room, with a margin, between `min` and `max`. Below
 * `min` text is no longer readable, so it is kept at `min` even if it slightly overflows.
 */
export function fitFont(lines: string[], room: { width: number; height: number }, max = 11, min = 5.5): number {
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const byWidth = (room.width * 0.86) / (longest * EM_PER_CHAR);
  const byHeight = (room.height * 0.8) / (lines.length * LINE_HEIGHT);
  return Math.round(Math.max(min, Math.min(max, byWidth, byHeight)) * 10) / 10;
}

/**
 * The largest a district label may be, in px: it grows with the map (a full-screen map gets larger names) and
 * by a third more in an exported picture, which is usually shrunk onto a slide.
 */
export function labelMaxPx(viewWidth: number, exporting = false): number {
  const base = Math.max(11, Math.min(13, viewWidth / 120));
  return Math.round(base * (exporting ? 1.2 : 1) * 10) / 10;
}

/** Below this size a flat name is hard to read: only then may it turn to stand upright (Nyarugenge). */
const TURN_BELOW_PX = 8;

/** The smallest a district label may be (Nyarugenge at the national view), larger in a picture. */
export const labelMinPx = (exporting = false) => (exporting ? 7 : 5.5);

/**
 * A label's font size and angle: lying flat, or turned to read bottom to top when the district is tall and narrow
 * (Nyarugenge) and the turned text can be clearly larger.
 */
export function fitText(lines: string[], room: { width: number; height: number }, max = 11, min = 5.5): { size: number; angle: number } {
  const flat = fitFont(lines, room, max, min);
  const turned = fitFont(lines, { width: room.height, height: room.width }, max, min);
  return flat < TURN_BELOW_PX && turned >= flat * 1.25 ? { size: turned, angle: 270 } : { size: flat, angle: 0 };
}

/** A district label as planned: on its district, or (a district too small for it) beside it with a pointer. */
export interface PlannedLabel {
  id: string;
  lines: string[];
  size: number;
  /** Where the text is centred (longitude, latitude). */
  at: [number, number];
  /** For a label moved beside its district: the district's point, and where the pointer meets the label. */
  pointer?: { from: [number, number]; to: [number, number] };
}

/** Directions tried for a moved label: the sides first (names are wide), then the corners, then above and below. */
const AROUND: [number, number][] = [[-1, 0], [1, 0], [-1, 1], [1, 1], [-1, -1], [1, -1], [0, -1], [0, 1]];

/**
 * Every district's label. One that is readable on its district (at least `TURN_BELOW_PX`) sits there, sized to
 * fit; a district too small for that (Nyarugenge at the national view) gets its label at a readable size beside
 * it, at the nearest spot clear of the other labels, with a pointer line back to a dot on the district.
 */
export function planLabels(
  items: { id: string; rings: number[][][]; lines: string[] }[],
  metersPerPx: number,
  font = { max: 11, min: 5.5 },
): PlannedLabel[] {
  // Screen pixels around a reference point (x right, y down), and back.
  const toPx = (p: [number, number], o: [number, number]): [number, number] =>
    [((p[0] - o[0]) * M_PER_DEG) / metersPerPx, (-(p[1] - o[1]) * M_PER_DEG) / metersPerPx];
  const toLonLat = (p: [number, number], o: [number, number]): [number, number] =>
    [o[0] + (p[0] * metersPerPx) / M_PER_DEG, o[1] - (p[1] * metersPerPx) / M_PER_DEG];
  const boxOf = (lines: string[], size: number) => ({
    w: Math.max(1, ...lines.map((l) => l.length)) * EM_PER_CHAR * size,
    h: textHeight(lines.length, size),
  });

  const rooms = items.map((it) => ({ it, room: districtRoom(it.rings, metersPerPx) })).filter((x): x is { it: typeof items[number]; room: Room } => !!x.room);
  const origin = rooms[0]?.room.at ?? [0, 0];
  const planned: PlannedLabel[] = [];
  const taken: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const moved: typeof rooms = [];
  for (const r of rooms) {
    const size = fitFont(r.it.lines, r.room, font.max, font.min);
    if (size < TURN_BELOW_PX && r.room.width * r.room.height > 0) {
      moved.push(r);
      continue;
    }
    planned.push({ id: r.it.id, lines: r.it.lines, size, at: r.room.at });
    const [x, y] = toPx(r.room.at, origin);
    const { w, h } = boxOf(r.it.lines, size);
    taken.push({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });
  }
  for (const r of moved) {
    const size = Math.max(font.min, Math.min(font.max, 9));
    const { w, h } = boxOf(r.it.lines, size);
    const [ax, ay] = toPx(r.room.at, origin);
    const gap = 3;
    const clear = (cx: number, cy: number) => {
      const b = { x0: cx - w / 2 - gap, y0: cy - h / 2 - gap, x1: cx + w / 2 + gap, y1: cy + h / 2 + gap };
      return !taken.some((o) => b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1);
    };
    // Just past the district's own edge, then further out step by step.
    const reach = Math.max(r.room.width, r.room.height) / 2 + 8;
    let spot: [number, number] | null = null;
    for (let k = 0; !spot && k < 14; k++) {
      for (const [dx, dy] of AROUND) {
        const n = Math.hypot(dx, dy);
        const cx = ax + (dx / n) * (reach + k * h * 0.7) + dx * (w / 2);
        const cy = ay + (dy / n) * (reach + k * h * 0.7) + dy * (h / 2);
        if (clear(cx, cy)) {
          spot = [cx, cy];
          break;
        }
      }
    }
    const [cx, cy] = spot ?? [ax - reach - w / 2, ay];
    taken.push({ x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 });
    // The pointer ends at the label's edge nearest the district.
    const ex = Math.min(cx + w / 2, Math.max(cx - w / 2, ax));
    const ey = Math.min(cy + h / 2, Math.max(cy - h / 2, ay));
    planned.push({
      id: r.it.id, lines: r.it.lines, size, at: toLonLat([cx, cy], origin),
      pointer: { from: r.room.at, to: toLonLat([ex, ey], origin) },
    });
  }
  return planned;
}

/** The height of `lines` lines of text at a font size. */
export const textHeight = (lines: number, fontPx: number) => lines * fontPx * LINE_HEIGHT;

export interface FittedGroup {
  /** Each circle's size and offset from the district's point (x right, y up), in pixels. */
  sizes: number[];
  offsets: [number, number][];
  /** The name's font size, and the offset of its top edge (negative: below the point). */
  nameFont: number;
  nameY: number;
}

/** No circle is drawn smaller than this, so its number stays readable (it may then reach past a tiny district). */
export const MIN_CIRCLE_PX = 20;

/**
 * A district's circles with its name under them, shrunk as little as needed (and never below `minCircle` px)
 * so the whole group fits inside the district's room, and centred on it.
 */
export function fitGroup(
  sizes: number[],
  layout: (sizes: number[]) => { offsets: [number, number][] },
  name: string,
  room: { width: number; height: number },
  minCircle = MIN_CIRCLE_PX,
  name_ = { max: 9, min: 5.5 },
): FittedGroup {
  const nameFont = fitFont([name], { width: room.width, height: room.height * 0.3 }, name_.max, name_.min);
  const nameH = textHeight(1, nameFont) + 2;
  const at = (k: number) => {
    const sz = sizes.map((s) => Math.max(Math.min(s, minCircle), s * k));
    const { offsets } = layout(sz);
    const left = Math.min(0, ...offsets.map(([dx], i) => dx - sz[i] / 2));
    const right = Math.max(0, ...offsets.map(([dx], i) => dx + sz[i] / 2));
    const top = Math.max(0, ...offsets.map(([, dy], i) => dy + sz[i] / 2));
    const bottom = Math.max(0, ...offsets.map(([, dy], i) => -dy + sz[i] / 2));
    const fits = right - left <= room.width * 0.96 && top + bottom + nameH <= room.height * 0.96;
    return { sz, offsets, top, bottom, fits };
  };
  // The largest scale that fits (or the smallest allowed, when even that does not).
  let g = at(1);
  if (!g.fits) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid).fits) lo = mid;
      else hi = mid;
    }
    g = at(lo);
  }
  // The group spans `top` above the point down to `bottom` + the name below it: centre that span on the point.
  const shift = -(g.top - g.bottom - nameH) / 2;
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    sizes: g.sz.map(r),
    offsets: g.offsets.map(([dx, dy]) => [r(dx), r(dy + shift)]),
    nameFont,
    nameY: r(-g.bottom + shift - 2),
  };
}
