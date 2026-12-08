import { describe, expect, it } from 'vitest';
import { labelValue, nearestOnBox, placeLabels, type MapLabel } from './mapLabels';

// Every line is 10 px per character wide, 12 px tall.
const size = (lines: string[]) => ({ w: Math.max(...lines.map((s) => s.length * 10)), h: lines.length * 12 });
const bounds = { width: 800, height: 600 };
const label = (name: string, x: number, y: number, weight: number): MapLabel => ({ x, y, lines: [name, '12.0%'], weight });

const boxesOverlap = (a: { cx: number; cy: number; w: number; h: number }, b: typeof a) =>
  Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2;

describe('placeLabels (exported map pictures)', () => {
  it('keeps a label on its district when there is room', () => {
    const [p] = placeLabels([label('NYAGATARE', 400, 100, 5)], size, bounds);
    expect([p.cx, p.cy, p.moved]).toEqual([400, 100, false]);
  });

  it('places every label of a crowded spot (Kigali): none dropped, none overlapping', () => {
    const kigali = [label('GASABO', 400, 300, 3), label('KICUKIRO', 410, 312, 2), label('NYARUGENGE', 380, 310, 1)];
    const placed = placeLabels(kigali, size, bounds);
    expect(placed.map((p) => p.lines[0]).sort()).toEqual(['GASABO', 'KICUKIRO', 'NYARUGENGE']);
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) expect(boxesOverlap(placed[i], placed[j])).toBe(false);
  });

  it('lets the largest district keep its spot and moves the smaller ones', () => {
    const placed = placeLabels([label('NYARUGENGE', 380, 310, 1), label('GASABO', 400, 300, 3)], size, bounds);
    expect(placed.find((p) => p.lines[0] === 'GASABO')!.moved).toBe(false);
    expect(placed.find((p) => p.lines[0] === 'NYARUGENGE')!.moved).toBe(true);
  });

  it('keeps moved labels inside the picture', () => {
    const placed = placeLabels([label('RUSIZI', 20, 590, 2), label('NYAMASHEKE', 25, 585, 1)], size, bounds);
    for (const p of placed) {
      expect(p.cx - p.w / 2).toBeGreaterThanOrEqual(0);
      expect(p.cy + p.h / 2).toBeLessThanOrEqual(600);
    }
  });
});

describe('nearestOnBox', () => {
  it('ends a leader line on the edge of the label nearest its district', () => {
    expect(nearestOnBox(0, 0, { cx: 50, cy: 50, w: 20, h: 10 })).toEqual([40, 45]);
    expect(nearestOnBox(50, 100, { cx: 50, cy: 50, w: 20, h: 10 })).toEqual([50, 55]);
  });
});

describe('labelValue', () => {
  it('writes values as the map labels do', () => {
    expect(labelValue(23.84, 'pct')).toBe('23.8%');
    expect(labelValue(7.5, 'dec1')).toBe('7.5');
    expect(labelValue(312340, 'int')).toBe('312,340');
  });
});
