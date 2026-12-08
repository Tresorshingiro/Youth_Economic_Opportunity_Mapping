import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Polygon from '@arcgis/core/geometry/Polygon';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import outline from './rwanda-outline.json';

/**
 * Everything outside Rwanda is shaded, as in School_report: a world polygon with
 * the country cut out. The outline (the union of the 30 districts) is built
 * ahead of time by `npm run data:rwanda-outline`.
 */

type Ring = number[][];

/** Twice the signed area: negative for clockwise rings (ArcGIS outer rings), positive for holes. */
export function signedArea(ring: Ring): number {
  return ring.reduce((s, [x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length];
    return s + (x1 * y2 - x2 * y1);
  }, 0);
}

/** Outer rings only: Rwanda has no enclaves, so any hole is a sliver between districts. */
export function outerRings(rings: Ring[]): Ring[] {
  return rings.filter((r) => signedArea(r) < 0);
}

const WORLD: Ring = [[-179, -85], [-179, 85], [179, 85], [179, -85], [-179, -85]];

/** The world (clockwise) with each country ring as a hole (counter-clockwise). */
export function maskRings(country: Ring[]): Ring[] {
  return [WORLD, ...outerRings(country).map((r) => [...r].reverse())];
}

/** Rwanda's outline rings (WGS84). */
export const RWANDA_RINGS: Ring[] = outline.rings;

/** Shade and border colour for the basemap in use. */
export function maskStyle(basemapId: string): { fill: number[]; line: number[] } {
  if (basemapId === 'satellite') return { fill: [0, 0, 0, 0.7], line: [255, 255, 255, 1] };
  if (basemapId === 'dark') return { fill: [11, 17, 32, 0.85], line: [203, 213, 225, 1] };
  return { fill: [247, 248, 250, 0.88], line: [71, 85, 105, 1] };
}

const symbolFor = (basemapId: string) => {
  const s = maskStyle(basemapId);
  return new SimpleFillSymbol({ color: s.fill, outline: { color: s.line, width: 2 } });
};

/** The shade outside a picked area: the same tone as outside Rwanda, a little lighter, so the country still reads. */
export function areaMaskStyle(basemapId: string): { fill: number[]; line: number[] } {
  const s = maskStyle(basemapId);
  return { fill: [...s.fill.slice(0, 3), Math.max(0, s.fill[3] - 0.15)], line: [250, 178, 25, 1] };
}

/**
 * A layer that shades everything outside a picked province, district, sector, cell or village, so only the
 * filtered area reads on the map. `set(null)` clears it (nothing picked).
 */
export function createAreaMask(basemapId: string): {
  layer: GraphicsLayer;
  set: (rings: Ring[] | null) => void;
  restyle: (basemapId: string) => void;
} {
  let id = basemapId;
  const layer = new GraphicsLayer({ title: 'Outside the picked area', listMode: 'hide' });
  const symbol = () => {
    const s = areaMaskStyle(id);
    return new SimpleFillSymbol({ color: s.fill, outline: { color: s.line, width: 2.5 } });
  };
  let graphic: Graphic | null = null;
  return {
    layer,
    set(rings) {
      layer.removeAll();
      graphic = null;
      if (!rings?.length) return;
      graphic = new Graphic({ geometry: new Polygon({ rings: maskRings(rings), spatialReference: { wkid: 4326 } }), symbol: symbol() });
      layer.add(graphic);
    },
    restyle(next) {
      id = next;
      if (graphic) graphic.symbol = symbol();
    },
  };
}

/** A layer that shades everything outside Rwanda; restyle it when the basemap changes. */
export function createRwandaMask(basemapId: string): { layer: GraphicsLayer; restyle: (basemapId: string) => void } {
  const graphic = new Graphic({
    geometry: new Polygon({ rings: maskRings(RWANDA_RINGS), spatialReference: { wkid: 4326 } }),
    symbol: symbolFor(basemapId),
  });
  const layer = new GraphicsLayer({ title: 'Outside Rwanda', listMode: 'hide', graphics: [graphic] });
  return {
    layer,
    restyle(id: string) {
      graphic.symbol = symbolFor(id);
    },
  };
}
