import { describe, expect, it, vi } from 'vitest';

vi.mock('@arcgis/core/Graphic', () => ({ default: class {} }));
vi.mock('@arcgis/core/layers/GraphicsLayer', () => ({ default: class {} }));
vi.mock('@arcgis/core/geometry/Polygon', () => ({ default: class {} }));
vi.mock('@arcgis/core/symbols/SimpleFillSymbol', () => ({ default: class {} }));

import { RWANDA_RINGS, maskRings, maskStyle, outerRings, signedArea } from './rwandaMask';

// ArcGIS: outer rings clockwise, holes counter-clockwise.
const clockwise = [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]];
const counter = [[0.4, 0.4], [0.6, 0.4], [0.6, 0.6], [0.4, 0.6], [0.4, 0.4]];

describe('Rwanda mask geometry', () => {
  it('tells outer rings from holes by their winding', () => {
    expect(signedArea(clockwise)).toBeLessThan(0);
    expect(signedArea(counter)).toBeGreaterThan(0);
  });

  it('drops the sliver holes the district union leaves inside the country', () => {
    expect(outerRings([clockwise, counter])).toEqual([clockwise]);
  });

  it('cuts every part of the country out of a world polygon', () => {
    const island = [[2, 2], [2, 3], [3, 3], [3, 2], [2, 2]];
    const rings = maskRings([clockwise, counter, island]);
    expect(rings).toHaveLength(3);
    expect(signedArea(rings[0])).toBeLessThan(0); // the world, clockwise
    expect(rings[0][0]).toEqual([-179, -85]);
    // Each country part becomes a hole: same points, counter-clockwise.
    expect(signedArea(rings[1])).toBeGreaterThan(0);
    expect(signedArea(rings[2])).toBeGreaterThan(0);
    expect([...rings[1]].reverse()).toEqual(clockwise);
  });

  it('ships a Rwanda outline: one main ring around the country, no holes', () => {
    expect(outerRings(RWANDA_RINGS)).toHaveLength(RWANDA_RINGS.length);
    const main = [...RWANDA_RINGS].sort((a, b) => signedArea(a) - signedArea(b))[0];
    const xs = main.map((p) => p[0]);
    const ys = main.map((p) => p[1]);
    expect(Math.min(...xs)).toBeGreaterThan(28.8);
    expect(Math.max(...xs)).toBeLessThan(31);
    expect(Math.min(...ys)).toBeGreaterThan(-2.9);
    expect(Math.max(...ys)).toBeLessThan(-1);
    // About 26,000 km² (1 square degree ≈ 12,300 km² at this latitude).
    expect(-signedArea(main) / 2).toBeGreaterThan(1.8);
    expect(-signedArea(main) / 2).toBeLessThan(2.2);
  });

  it('darkens outside the country on imagery with a white border, and lightens it on light basemaps', () => {
    expect(maskStyle('satellite')).toEqual({ fill: [0, 0, 0, 0.7], line: [255, 255, 255, 1] });
    expect(maskStyle('light').fill[3]).toBeGreaterThan(0.8);
    expect(maskStyle('light').fill[0]).toBeGreaterThan(200);
    expect(maskStyle('dark').fill[0]).toBeLessThan(40);
  });
});
