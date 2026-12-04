/**
 * Charts and maps as images for reports and slides: the picture with its title and subtitle above, an optional
 * legend below, and a footer naming the app and the date. Drawn on a canvas at twice the screen size, in the
 * page's own colours (light mode gives a white background).
 */

export interface LegendRow {
  color: string;
  label: string;
  shape?: 'square' | 'dot';
}

export interface ImageParts {
  title: string;
  subtitle?: string;
  /** The chart or map picture, and its size in CSS pixels. */
  image: CanvasImageSource;
  width: number;
  height: number;
  legend?: { title?: string; items: LegendRow[]; note?: string };
}

const SCALE = 2;
const PAD = 24;

/** The page's card, text and muted colours, and its font. */
function pageColours() {
  const probe = (cls: string) => {
    const el = document.createElement('div');
    el.className = cls;
    el.style.position = 'absolute';
    el.style.visibility = 'hidden';
    document.body.appendChild(el);
    const s = getComputedStyle(el);
    const out = { bg: s.backgroundColor, fg: s.color };
    el.remove();
    return out;
  };
  const card = probe('bg-card text-ink');
  const muted = probe('text-muted');
  const bg = !card.bg || card.bg === 'rgba(0, 0, 0, 0)' ? '#ffffff' : card.bg;
  return { bg, ink: card.fg || '#0f172a', muted: muted.fg || '#64748b', font: getComputedStyle(document.body).fontFamily || 'sans-serif' };
}

/** Words of `text` in lines no wider than `max`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export function footerText(date = new Date()): string {
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return `Youth Economic Opportunity Mapping · exported ${day}`;
}

/** The finished picture: title, subtitle, image, legend and footer. */
export function composeImage(parts: ImageParts): HTMLCanvasElement {
  const c = pageColours();
  const width = Math.max(parts.width, 480) + PAD * 2;
  const inner = width - PAD * 2;
  const measure = document.createElement('canvas').getContext('2d')!;

  measure.font = `600 17px ${c.font}`;
  const titleLines = wrap(measure, parts.title, inner);
  measure.font = `12.5px ${c.font}`;
  const subLines = parts.subtitle ? wrap(measure, parts.subtitle, inner) : [];

  // Legend rows: swatches with labels, wrapped across the width.
  const items = parts.legend?.items ?? [];
  measure.font = `12px ${c.font}`;
  const placed: { x: number; row: number; item: LegendRow }[] = [];
  let x = 0;
  let row = 0;
  for (const item of items) {
    const w = 16 + measure.measureText(item.label).width + 18;
    if (x > 0 && x + w > inner) {
      x = 0;
      row += 1;
    }
    placed.push({ x, row, item });
    x += w;
  }
  const noteLines = parts.legend?.note ? wrap(measure, parts.legend.note, inner) : [];
  const legendH = items.length
    ? (parts.legend?.title ? 20 : 0) + (row + 1) * 20 + noteLines.length * 16 + 8
    : 0;

  const height = PAD + titleLines.length * 22 + subLines.length * 17 + 12 + parts.height + (legendH ? 14 + legendH : 0) + 30 + PAD - 10;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * SCALE);
  canvas.height = Math.round(height * SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'top';

  let y = PAD;
  ctx.fillStyle = c.ink;
  ctx.font = `600 17px ${c.font}`;
  for (const l of titleLines) {
    ctx.fillText(l, PAD, y);
    y += 22;
  }
  ctx.fillStyle = c.muted;
  ctx.font = `12.5px ${c.font}`;
  for (const l of subLines) {
    ctx.fillText(l, PAD, y);
    y += 17;
  }
  y += 12;
  ctx.drawImage(parts.image, PAD + (inner - parts.width) / 2, y, parts.width, parts.height);
  y += parts.height;

  if (items.length) {
    y += 14;
    if (parts.legend?.title) {
      ctx.fillStyle = c.ink;
      ctx.font = `600 12px ${c.font}`;
      ctx.fillText(parts.legend.title, PAD, y);
      y += 20;
    }
    ctx.font = `12px ${c.font}`;
    for (const p of placed) {
      const px = PAD + p.x;
      const py = y + p.row * 20;
      ctx.fillStyle = p.item.color;
      if (p.item.shape === 'dot') {
        ctx.beginPath();
        ctx.arc(px + 6, py + 7, 6, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(px, py + 1, 12, 12);
      ctx.fillStyle = c.ink;
      ctx.fillText(p.item.label, px + 16, py + 1);
    }
    y += (row + 1) * 20;
    ctx.fillStyle = c.muted;
    for (const l of noteLines) {
      ctx.fillText(l, PAD, y);
      y += 16;
    }
    y += 8;
  }

  ctx.fillStyle = c.muted;
  ctx.font = `11px ${c.font}`;
  ctx.fillText(footerText(), PAD, height - PAD - 2);
  return canvas;
}

/** A file name from a title: "Youth per district" -> "youth-per-district-2026-12-04.png". */
export function fileName(title: string, date = new Date()): string {
  const slug = title.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 60) || 'export';
  return `${slug}-${date.toISOString().slice(0, 10)}.png`;
}

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image'))), 'image/png'));

export async function downloadCanvas(canvas: HTMLCanvasElement, title: string): Promise<void> {
  const url = URL.createObjectURL(await toBlob(canvas));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName(title);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Whether this browser can put an image on the clipboard. */
export const canCopyImage = () => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

export async function copyCanvas(canvas: HTMLCanvasElement): Promise<void> {
  // The promise form keeps Safari's user-gesture check happy.
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': toBlob(canvas) })]);
}

/** Opens the picture alone in a new window and prints it. */
export function printCanvas(canvas: HTMLCanvasElement, title: string): void {
  const w = window.open('', '_blank');
  if (!w) throw new Error('The print window was blocked. Allow pop-ups for this site and try again.');
  const doc = w.document;
  doc.title = title;
  const style = doc.createElement('style');
  style.textContent = '@page{margin:12mm}html,body{margin:0}img{display:block;max-width:100%;max-height:100vh;margin:0 auto}';
  doc.head.appendChild(style);
  const img = doc.createElement('img');
  img.alt = title;
  img.onload = () => {
    w.focus();
    w.print();
  };
  img.src = canvas.toDataURL('image/png');
  doc.body.appendChild(img);
}

/** Loads an image from a URL (an SVG or PNG data or blob URL). */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not draw the picture'));
    img.src = src;
  });
}
