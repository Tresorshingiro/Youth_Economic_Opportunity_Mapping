import { describe, expect, it, vi } from 'vitest';

vi.mock('@arcgis/core/Basemap', () => ({ default: class { constructor(p: object) { Object.assign(this, p); } } }));
vi.mock('@arcgis/core/layers/WebTileLayer', () => ({ default: class { constructor(p: object) { Object.assign(this, p); } } }));

import { BASEMAPS, DEFAULT_BASEMAP, IMAGERY_EFFECT, LABELS_MIN_SCALE, PAN_LIMIT, RWANDA_EXTENT, isDarkBasemap, makeBasemap } from './basemap';

type Tiles = { urlTemplate: string; effect?: string; minScale?: number };
type Built = { id: string; title: string; thumbnailUrl: string; baseLayers: Tiles[]; referenceLayers?: Tiles[] };
const build = (id: string) => makeBasemap(id) as unknown as Built;

describe('basemaps', () => {
  it('defaults to brightened imagery, with labels only once zoomed in', () => {
    expect(DEFAULT_BASEMAP).toBe('satellite');
    const b = build('satellite');
    expect(b.title).toBe('Imagery');
    expect(b.baseLayers[0].urlTemplate).toContain('services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{level}/{row}/{col}');
    expect(b.baseLayers[0].effect).toBe(IMAGERY_EFFECT);
    expect(b.referenceLayers?.[0].urlTemplate).toContain('Reference/World_Boundaries_and_Places');
    expect(b.referenceLayers?.[0].minScale).toBe(LABELS_MIN_SCALE);
  });

  it('leaves the other basemaps unfiltered', () => {
    expect(build('streets').baseLayers[0].effect).toBeUndefined();
  });

  it('lets the map pan only a little beyond Rwanda', () => {
    expect(PAN_LIMIT.xmin).toBeLessThan(RWANDA_EXTENT.xmin);
    expect(PAN_LIMIT.xmax).toBeGreaterThan(RWANDA_EXTENT.xmax);
    expect(PAN_LIMIT.ymin).toBeLessThan(RWANDA_EXTENT.ymin);
    expect(PAN_LIMIT.ymax).toBeGreaterThan(RWANDA_EXTENT.ymax);
    expect(PAN_LIMIT.xmax - PAN_LIMIT.xmin).toBeLessThan(3);
  });

  it('offers satellite, streets, topographic, light and dark, all key-free with thumbnails', () => {
    expect(BASEMAPS.map((b) => b.id)).toEqual(['satellite', 'streets', 'topo', 'light', 'dark']);
    for (const def of BASEMAPS) {
      const b = build(def.id);
      expect(b.id).toBe(def.id);
      expect(b.title).toBeTruthy();
      // The services' own /info/thumbnail images are blank grey placeholders: preview a real tile over Kigali.
      expect(b.thumbnailUrl).toMatch(/^https:\/\/services\.arcgisonline\.com\/.*\/MapServer\/tile\/9\/258\/298$/);
      expect(b.baseLayers[0].urlTemplate).not.toContain('cartocdn');
    }
  });

  it('knows which basemaps need light outlines', () => {
    expect(isDarkBasemap('satellite')).toBe(true);
    expect(isDarkBasemap('dark')).toBe(true);
    expect(isDarkBasemap('light')).toBe(false);
  });
});
