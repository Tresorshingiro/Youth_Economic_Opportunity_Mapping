import { describe, expect, it } from 'vitest';
import { buildFoodBasket, districtFromSector, toMapGeoJson } from './foodBasket';
import { FOOD_BASKET_FIELDS, FOOD_BASKET_WHERE, type FoodBasket } from '../lib/api';

const fb: FoodBasket = {
  type: 'FeatureCollection',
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

describe('the food basket query', () => {
  it('never asks the service for contact names, phone numbers or usernames', () => {
    const personal = ['contact_name', 'phone', 'respondent_name', 'username', 'creator', 'editor', 'created_user', 'last_edited_user', 'globalid', '*'];
    for (const f of personal) expect(FOOD_BASKET_FIELDS).not.toContain(f);
    expect(FOOD_BASKET_WHERE).toMatch(/todelete/);
  });
});

describe('buildFoodBasket (live FoodBasketSitesJoined rows)', () => {
  const square = { id: '57', rings: [[[29.9, -2.1], [29.9, -1.9], [30.1, -1.9], [30.1, -2.1], [29.9, -2.1]]] };
  const rows = [
    { objectid: 1, site_name: 'Rwabicuma', district_id: '', sector_id: '1104', sectors: 'Gitega', x_long: 30.01, y_lat: -1.94, area_ha: 6,
      seasons: 'a,B,a', crops_season_a: 'Ibigori, Ibishyimbo', management_name: 'Cooperative URUMURI', last_edited_date: Date.UTC(2025, 2, 9) },
    { objectid: 2, site_name: 'No codes', sector_id: null, x_long: 30.0, y_lat: -2.0, last_edited_date: Date.UTC(2024, 0, 1) },
    { objectid: 3, site_name: 'No location', sector_id: '1104', x_long: null, y_lat: null },
    { objectid: 4, site_name: 'Outside', sector_id: '', x_long: 35, y_lat: 5 },
  ];
  const out = buildFoodBasket(rows, [square]);

  it('takes the district from the admin sector code, or from the location when codes are missing', () => {
    expect(out.features.map((f) => f.properties.district_id)).toEqual(['11', '57']);
    expect(districtFromSector('5703')).toBe('57');
    expect(districtFromSector('')).toBeNull();
  });

  it('translates crops, tidies seasons and keeps who manages the site', () => {
    const p = out.features[0].properties;
    expect(p.crops_a).toEqual(['Maize', 'Beans']);
    expect(p.seasons).toEqual(['A', 'B']);
    expect(p.managed_by).toBe('Cooperative URUMURI');
    expect(p.surveyed).toBe(true);
    expect(out.features[1].properties.surveyed).toBe(false);
  });

  it('dates the data by its newest edit', () => {
    expect(out.updated).toBe('2025-03-09');
  });
});
