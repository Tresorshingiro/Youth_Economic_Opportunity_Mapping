import { describe, expect, it } from 'vitest';
import { toMapGeoJson } from './foodBasket';
import type { FoodBasket } from '../lib/api';

const fb: FoodBasket = {
  type: 'FeatureCollection',
  generatedFrom: '2024-10-14',
  features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [30, -2] }, properties: { district_id: '11', crops_a: ['Maize', 'Beans'], seasons: ['A', 'B'], surveyed: true } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [30.1, -2.1] }, properties: { district_id: '12', surveyed: false } },
  ],
};

describe('toMapGeoJson (review #8)', () => {
  const out = JSON.parse(toMapGeoJson(fb));

  it('flattens list attributes to readable text for the map layer', () => {
    expect(out.features[0].properties.crops_a).toBe('Maize, Beans');
    expect(out.features[0].properties.seasons).toBe('A, B');
  });

  it('labels sites without survey answers as "Not surveyed"', () => {
    expect(out.features[0].properties.survey_status).toBe('Surveyed');
    expect(out.features[1].properties.survey_status).toBe('Not surveyed');
  });
});
