import { describe, expect, it, vi } from 'vitest';

vi.mock('@arcgis/core/Basemap', () => ({ default: class { constructor(p: object) { Object.assign(this, p); } } }));
vi.mock('@arcgis/core/layers/WebTileLayer', () => ({ default: class { constructor(p: object) { Object.assign(this, p); } } }));

import { themedBasemap } from './basemap';

const url = (b: unknown) => (b as { baseLayers: { urlTemplate: string }[] }).baseLayers[0].urlTemplate;

describe('themedBasemap', () => {
  it('uses key-free Esri canvas tiles (CARTO now answers "API key required")', () => {
    expect(url(themedBasemap('light'))).toContain('services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base');
    expect(url(themedBasemap('dark'))).toContain('Canvas/World_Dark_Gray_Base');
    expect(url(themedBasemap('light'))).not.toContain('cartocdn');
  });
});