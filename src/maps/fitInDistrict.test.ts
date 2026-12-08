import { describe, expect, it } from 'vitest';
import { districtRoom, fitFont, fitGroup, fitText, labelMaxPx, planLabels, textHeight } from './fitInDistrict';
import { bubbleLayout } from '../data/districtGroups';

describe('fitGroup', () => {
  const sizes = [42, 36, 30, 24];
  /** The group's box (circles and name), relative to the district's point. */
  const box = (g: ReturnType<typeof fitGroup>, name: string) => {
    const xs = g.offsets.flatMap(([dx], i) => [dx - g.sizes[i] / 2, dx + g.sizes[i] / 2]);
    const ys = g.offsets.flatMap(([, dy], i) => [dy - g.sizes[i] / 2, dy + g.sizes[i] / 2]);
    const nameW = g.nameFont * 0.68 * name.length;
    return { w: Math.max(Math.max(...xs) - Math.min(...xs), nameW), top: Math.max(...ys), bottom: g.nameY - textHeight(1, g.nameFont) };
  };

  it('keeps full size where the district has room', () => {
    const g = fitGroup(sizes, bubbleLayout, 'NYAGATARE', { width: 400, height: 400 });
    expect(g.sizes).toEqual(sizes);
  });

  it('never shrinks a circle below readable, even in a tiny district (Kigali at the national view)', () => {
    const g = fitGroup(sizes, bubbleLayout, 'NYARUGENGE', { width: 30, height: 30 });
    expect(Math.min(...g.sizes)).toBeGreaterThanOrEqual(20);
  });

  it('shrinks the circles and name into a small district, centred on it', () => {
    const room = { width: 70, height: 80 };
    const g = fitGroup(sizes, bubbleLayout, 'HUYE', room);
    const b = box(g, 'HUYE');
    expect(b.w).toBeLessThanOrEqual(room.width);
    expect(b.top - b.bottom).toBeLessThanOrEqual(room.height);
    expect(Math.abs(b.top + b.bottom)).toBeLessThan(4);
    // Circles never overlap after shrinking.
    for (let i = 0; i < sizes.length; i++) for (let j = i + 1; j < sizes.length; j++) {
      const d = Math.hypot(g.offsets[i][0] - g.offsets[j][0], g.offsets[i][1] - g.offsets[j][1]);
      expect(d).toBeGreaterThanOrEqual((g.sizes[i] + g.sizes[j]) / 2 - 0.2);
    }
  });
});

// A square district 0.1° wide (about 11 km), and a thin one (0.1° by 0.02°).
const square = [[[30, -2], [30, -1.9], [30.1, -1.9], [30.1, -2], [30, -2]]];
const thin = [[[30, -2], [30, -1.98], [30.1, -1.98], [30.1, -2], [30, -2]]];

describe('districtRoom', () => {
  it('measures the district across and down in screen pixels, at its middle', () => {
    // 111.32 m per px: 0.1° is 100 px.
    const r = districtRoom(square, 111.32)!;
    expect(r.at[0]).toBeCloseTo(30.05);
    expect(r.at[1]).toBeCloseTo(-1.95);
    expect(r.width).toBeCloseTo(100, 0);
    expect(r.height).toBeCloseTo(100, 0);
  });

  it('shrinks as the map zooms out', () => {
    expect(districtRoom(square, 222.64)!.width).toBeCloseTo(50, 0);
  });
});

describe('labelMaxPx', () => {
  it('grows with the map and more in a picture', () => {
    expect(labelMaxPx(700)).toBe(11);
    expect(labelMaxPx(1700)).toBe(13);
    expect(labelMaxPx(1700, true)).toBe(15.6);
    expect(labelMaxPx(700, true)).toBeCloseTo(13.2, 1);
  });
});

describe('fitText', () => {
  it('turns the name of a tall, narrow district (Nyarugenge) so it reads larger', () => {
    const t = fitText(['NYARUGENGE', '19.4%'], { width: 22, height: 60 });
    expect(t.angle).toBe(270);
    expect(t.size).toBeGreaterThan(fitFont(['NYARUGENGE', '19.4%'], { width: 22, height: 60 }));
  });

  it('keeps a readable flat name flat, even in a tall district', () => {
    expect(fitText(['MUHANGA', '32.3%'], { width: 60, height: 140 }, 15.6, 7).angle).toBe(0);
  });

  it('keeps names flat where they fit flat', () => {
    expect(fitText(['GASABO', '21.3%'], { width: 120, height: 90 })).toEqual({ size: 11, angle: 0 });
  });
});

describe('fitFont', () => {
  it('keeps a long name inside a small district (Nyarugenge at the national view)', () => {
    const room = { width: 42, height: 40 };
    const f = fitFont(['NYARUGENGE', '13.2%'], room);
    expect(f * 0.68 * 'NYARUGENGE'.length).toBeLessThanOrEqual(42);
    expect(f).toBeLessThan(8.5);
  });

  it('uses the full size where there is room, and never shrinks below readable', () => {
    expect(fitFont(['NYAGATARE'], { width: 400, height: 300 })).toBe(11);
    expect(fitFont(['NYARUGENGE'], { width: 5, height: 5 })).toBe(5.5);
  });

  it('fits a thin district by its height', () => {
    const r = districtRoom(thin, 111.32)!;
    expect(fitFont(['A', 'B'], r)).toBeLessThanOrEqual((r.height * 0.8) / 2.4 + 0.05);
  });
});

describe('planLabels (a district too small for its label gets it beside it, with a pointer)', () => {
  const sq = (x: number, y: number, d: number) => [[[x, y], [x, y + d], [x + d, y + d], [x + d, y], [x, y]]];
  // Two large districts either side of a tiny one (Nyarugenge between Kamonyi and Kicukiro).
  const items = [
    { id: 'west', rings: sq(29.8, -2.1, 0.2), lines: ['KAMONYI', '28.8%'] },
    { id: 'tiny', rings: sq(30.0, -2.0, 0.02), lines: ['NYARUGENGE', '19.4%'] },
    { id: 'east', rings: sq(30.02, -2.1, 0.2), lines: ['KICUKIRO', '19.1%'] },
  ];
  // 111.32 m per px: 0.2° is 200 px, the tiny district 20 px.
  const plan = planLabels(items, 111.32, { max: 11, min: 5.5 });
  const byId = new Map(plan.map((p) => [p.id, p]));

  it('keeps labels that fit on their district, without a pointer', () => {
    expect(byId.get('west')?.pointer).toBeUndefined();
    expect(byId.get('east')?.pointer).toBeUndefined();
  });

  it('moves the tiny district\'s label out at a readable size, pointing back at it', () => {
    const t = byId.get('tiny')!;
    expect(t.pointer).toBeDefined();
    expect(t.size).toBeGreaterThanOrEqual(8);
    expect(t.pointer!.from[0]).toBeCloseTo(30.01, 2);
    expect(t.pointer!.from[1]).toBeCloseTo(-1.99, 2);
    // Its text sits away from the district.
    expect(Math.hypot(t.at[0] - 30.01, t.at[1] + 1.99)).toBeGreaterThan(0.015);
  });

  it('places the moved label clear of the other labels', () => {
    const px = (p: [number, number]) => [p[0] * 1000, -p[1] * 1000]; // 0.001° = 1 px here
    const box = (p: (typeof plan)[number]) => {
      const [x, y] = px(p.at);
      const w = Math.max(...p.lines.map((l) => l.length)) * 0.68 * p.size;
      const h = p.lines.length * 1.2 * p.size;
      return { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
    };
    const t = box(byId.get('tiny')!);
    for (const id of ['west', 'east']) {
      const o = box(byId.get(id)!);
      expect(t.x0 < o.x1 && o.x0 < t.x1 && t.y0 < o.y1 && o.y0 < t.y1).toBe(false);
    }
  });
});
