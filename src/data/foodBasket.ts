import type { FoodBasket } from '../lib/api';

/**
 * GeoJSON text for the map layer. GeoJSONLayer cannot hold list attributes, so
 * lists become readable text, and each site gets a survey status so the ~3,870
 * sites without survey answers say so instead of showing an empty popup.
 */
export function toMapGeoJson(fb: FoodBasket): string {
  return JSON.stringify({
    type: 'FeatureCollection',
    features: fb.features.map((f) => ({
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        ...Object.fromEntries(Object.entries(f.properties).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v])),
        survey_status: f.properties.surveyed ? 'Surveyed' : 'Not surveyed',
      },
    })),
  });
}
