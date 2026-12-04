import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

vi.mock('../lib/api', async (orig) => {
  const real = await orig<typeof import('../lib/api')>();
  return {
    ...real,
    countByDistrict: vi.fn(async (url: string) => {
      if (url.endsWith('/13')) throw new Error('timed out');
      if (url.endsWith('/4') || url.endsWith('/5')) throw new Error('Field name [district_id] does not exist.');
      return new Map([['12', 3]]);
    }),
    countByDistrictName: vi.fn(async () => new Map([['12', 92]])),
    fetchDistrictShapes: vi.fn(async () => [
      { id: '11', name: 'Nyarugenge', rings: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] },
      { id: '12', name: 'Gasabo', rings: [[[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]]] },
    ]),
    queryAll: vi.fn(async () => [
      { objectid: 1, longitude: 0.5, latitude: 0.5 },
      { objectid: 2, longitude: 1.5, latitude: 0.5 },
      { objectid: 3, longitude: 1.2, latitude: 0.2 },
      { objectid: 4, longitude: 9, latitude: 9 },
    ]),
    // Coffee washing stations keep their position in the geometry only.
    fetchPointGeometries: vi.fn(async () => [
      { objectid: 10, lon: 1.5, lat: 0.5 },
      { objectid: 11, lon: 0.5, lat: 0.5 },
      { objectid: 12, lon: 1.7, lat: 0.3 },
    ]),
    // The ~13,000 food basket rows are still downloading.
    fetchFoodBasketRows: vi.fn(() => new Promise(() => undefined)),
  };
});

import { useLayerStats } from './useLayerStats';

describe('useLayerStats', () => {
  it('finishes loading the service layer counts without waiting for the food basket download (review #3)', async () => {
    const { result } = renderHook(() => useLayerStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    // The 27 service layers; the food basket, the flagship sites and the cooperatives load on their own.
    expect(result.current.stats.filter((s) => !['food-basket', 'flagships', 'cooperatives'].includes(s.key))).toHaveLength(27);
    expect(result.current.stats.find((s) => s.key === 'restaurants')?.status).toBe('failed');
    expect(result.current.stats.find((s) => s.key === 'banks')?.byDistrict.get('12')).toBe(3);
    expect(result.current.foodBasket).toBeNull();
  });

  it('counts the health layers and the mining register, leaving out closed and illegal mines', async () => {
    const api = await import('../lib/api');
    const { result } = renderHook(() => useLayerStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.stats.find((s) => s.key === 'health-centres')?.byDistrict.get('12')).toBe(3);
    expect(result.current.stats.find((s) => s.key === 'health-posts')?.status).toBe('ok');
    expect(result.current.stats.find((s) => s.key === 'mining-sites')?.byDistrict.get('12')).toBe(92);
    const miningCall = vi.mocked(api.countByDistrictName).mock.calls.find(([url]) => url.includes('RW_Mining_Register_Admin'));
    expect(miningCall?.[2]).toMatch(/kind = 'RMB mine site'.*NOT IN \('Closed', 'Abandoned'\)/);
  });

  it('places coffee washing stations by their geometry, including rows without a district name', async () => {
    const { result } = renderHook(() => useLayerStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const coffee = result.current.stats.find((s) => s.key === 'coffee-washing')!;
    expect(coffee.status).toBe('ok');
    expect(coffee.byDistrict).toEqual(new Map([['12', 2], ['11', 1]]));
    expect(result.current.pointIds.get('coffee-washing')?.get('12')).toEqual([10, 12]);
  });

  it('counts FDA industries by district name and garages by location', async () => {
    const { result } = renderHook(() => useLayerStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const fda = result.current.stats.find((s) => s.key === 'fda-industries')!;
    expect(fda.status).toBe('ok');
    expect(fda.byDistrict.get('12')).toBe(92);
    const garages = result.current.stats.find((s) => s.key === 'garages')!;
    expect(garages.status).toBe('ok');
    expect(Object.fromEntries(garages.byDistrict)).toEqual({ '11': 1, '12': 2 });
    expect(result.current.pointIds.get('garages')?.get('12')).toEqual([2, 3]);
  });
});
