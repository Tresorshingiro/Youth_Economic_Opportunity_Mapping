import Basemap from '@arcgis/core/Basemap';
import WebTileLayer from '@arcgis/core/layers/WebTileLayer';
import type { Mode } from '../theme';

/**
 * Neutral key-free basemap that follows the app theme: Esri Light / Dark Gray Canvas
 * tile services. (CARTO tiles now return an "API key required" watermark.)
 */
export function themedBasemap(mode: Mode): Basemap {
  const style = mode === 'dark' ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base';
  return new Basemap({
    baseLayers: [
      new WebTileLayer({
        urlTemplate: `https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/${style}/MapServer/tile/{level}/{row}/{col}`,
        copyright: 'Esri, HERE, Garmin, © OpenStreetMap contributors',
      }),
    ],
  });
}

/** Rwanda, with a little breathing room. */
export const RWANDA_EXTENT = { xmin: 28.8, ymin: -2.85, xmax: 30.9, ymax: -1.05, spatialReference: { wkid: 4326 } };
