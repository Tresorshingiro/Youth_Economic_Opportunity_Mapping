/**
 * District labels drawn onto an exported map picture. The live map leaves out any label that would overlap
 * another (Nyarugenge, squeezed between Gasabo and Kicukiro, was the usual one), which is right on screen but
 * wrong in a picture for a report: there every district must be named. Here every label is placed: on its
 * district when there is room, otherwise moved to the nearest free spot with a leader line back to it.
 */

/** A value as the map's district labels write it (their Arcade patterns '#,##0.0' and '#,###'). */
export function labelValue(v: number, kind: 'pct' | 'int' | 'dec1' | 'money'): string {
  if (kind === 'pct' || kind === 'dec1') {
    const s = v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return kind === 'pct' ? `${s}%` : s;
  }
  return Math.round(v).toLocaleString('en-US');
}

export interface MapLabel {
  /** Where the label belongs, in picture pixels. */
  x: number;
  y: number;
  lines: string[];
  /** Larger labels are placed first and keep their spot; smaller districts move if they must. */
  weight: number;
}

export interface PlacedLabel extends MapLabel {
  /** The label's box (centre and size). */
  cx: number;
  cy: number;
  w: number;
  h: number;
  moved: boolean;
}

interface Box { x0: number; y0: number; x1: number; y1: number }

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Directions tried around a crowded label: above and below first (labels are wide), then the sides and corners. */
const DIRECTIONS: [number, number][] = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];

/**
 * Places every label without overlaps where it can: on its spot, else the closest free spot around it, inside
 * the picture. A label with no free spot within reach stays on its own spot rather than being dropped.
 */
export function placeLabels(
  labels: MapLabel[],
  size: (lines: string[]) => { w: number; h: number },
  bounds: { width: number; height: number },
  gap = 2,
): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  const boxes: Box[] = [];
  const order = [...labels].sort((a, b) => b.weight - a.weight);
  for (const l of order) {
    const { w, h } = size(l.lines);
    const boxAt = (cx: number, cy: number): Box => ({ x0: cx - w / 2 - gap, y0: cy - h / 2 - gap, x1: cx + w / 2 + gap, y1: cy + h / 2 + gap });
    const fits = (b: Box) => b.x0 >= 0 && b.y0 >= 0 && b.x1 <= bounds.width && b.y1 <= bounds.height && !boxes.some((o) => overlaps(o, b));
    let spot: [number, number] | null = fits(boxAt(l.x, l.y)) ? [l.x, l.y] : null;
    const step = h * 0.6;
    for (let k = 1; !spot && k <= 12; k++) {
      for (const [dx, dy] of DIRECTIONS) {
        // Sideways moves go far enough to clear a label's half-width, not only its height.
        const cx = l.x + dx * (k * step + (dx ? w / 2 : 0));
        const cy = l.y + dy * (k * step + (dy ? h / 2 : 0));
        if (fits(boxAt(cx, cy))) {
          spot = [cx, cy];
          break;
        }
      }
    }
    const [cx, cy] = spot ?? [l.x, l.y];
    boxes.push(boxAt(cx, cy));
    placed.push({ ...l, cx, cy, w, h, moved: cx !== l.x || cy !== l.y });
  }
  return placed;
}

/** The point of a box nearest a spot outside it: where a leader line meets the label. */
export function nearestOnBox(px: number, py: number, b: { cx: number; cy: number; w: number; h: number }): [number, number] {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return [clamp(px, b.cx - b.w / 2, b.cx + b.w / 2), clamp(py, b.cy - b.h / 2, b.cy + b.h / 2)];
}

/** Draws the labels as the map does: bold white text with a dark halo; a moved label gets a leader line and a dot. */
export function drawLabels(ctx: CanvasRenderingContext2D, labels: MapLabel[], fontPx: number, bounds: { width: number; height: number }): void {
  const lineH = Math.round(fontPx * 1.2);
  ctx.save();
  // The page's own font (Inter, always loaded): a font the page has not loaded would silently fall back.
  ctx.font = `bold ${fontPx}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const size = (lines: string[]) => ({ w: Math.max(...lines.map((s) => ctx.measureText(s).width)), h: lines.length * lineH });
  const placed = placeLabels(labels, size, bounds, Math.round(fontPx * 0.25));

  // Leader lines first, so no line crosses a label's text.
  for (const p of placed.filter((q) => q.moved)) {
    const [ex, ey] = nearestOnBox(p.x, p.y, p);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = fontPx * 0.28;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = fontPx * 0.11;
    ctx.stroke();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(p.x, p.y, fontPx * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = fontPx * 0.08;
    ctx.stroke();
  }

  for (const p of placed) {
    p.lines.forEach((s, i) => {
      const y = p.cy - p.h / 2 + lineH * (i + 0.5);
      ctx.strokeStyle = 'rgba(0,0,0,0.78)';
      ctx.lineWidth = fontPx * 0.3;
      ctx.strokeText(s, p.cx, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(s, p.cx, y);
    });
  }
  ctx.restore();
}
