import Basemap from '@arcgis/core/Basemap';
import WebTileLayer from '@arcgis/core/layers/WebTileLayer';
import type { Mode } from '../theme';

/** Neutral key-free basemap that follows the app theme (CARTO Positron / Dark Matter). */
export function themedBasemap(mode: Mode): Basemap {
  const style = mode === 'dark' ? 'dark_all' : 'light_all';
  return new Basemap({
    baseLayers: [
      new WebTileLayer({
        urlTemplate: `https://{subDomain}.basemaps.cartocdn.com/${style}/{level}/{col}/{row}.png`,
        subDomains: ['a', 'b', 'c', 'd'],
        copyright: '© OpenStreetMap contributors © CARTO',
      }),
    ],
  });
}

/** Rwanda, with a little breathing room. */
export const RWANDA_EXTENT = { xmin: 28.8, ymin: -2.85, xmax: 30.9, ymax: -1.05, spatialReference: { wkid: 4326 } };
