import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@arcgis/core/Basemap', () => ({ default: class { constructor(p: object) { Object.assign(this, p); } } }));
vi.mock('@arcgis/core/layers/WebTileLayer', () => ({ default: class { constructor(p: object) { Object.assign(this, p); } } }));

import { BASEMAPS, DEFAULT_BASEMAP, isDarkBasemap, loadBasemapChoice, makeBasemap, saveBasemapChoice } from './basemap';

type Built = { id: string; title: string; thumbnailUrl: string; baseLayers: { urlTemplate: string }[]; referenceLayers?: { urlTemplate: string }[] };
const build = (id: string) => makeBasemap(id) as unknown as Built;

afterEach(() => localStorage.clear());

describe('basemaps', () => {
  it('defaults to satellite imagery with place and boundary labels on top', () => {
    expect(DEFAULT_BASEMAP).toBe('satellite');
    const b = build('satellite');
    expect(b.baseLayers[0].urlTemplate).toContain('services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{level}/{row}/{col}');
    expect(b.referenceLayers?.[0].urlTemplate).toContain('Reference/World_Boundaries_and_Places');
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

  it('remembers the chosen basemap and ignores unknown values', () => {
    expect(loadBasemapChoice()).toBe('satellite');
    saveBasemapChoice('topo');
    expect(loadBasemapChoice()).toBe('topo');
    localStorage.setItem('yeom-basemap', 'nonsense');
    expect(loadBasemapChoice()).toBe('satellite');
  });

  it('knows which basemaps need light outlines', () => {
    expect(isDarkBasemap('satellite')).toBe(true);
    expect(isDarkBasemap('dark')).toBe(true);
    expect(isDarkBasemap('light')).toBe(false);
  });
});
