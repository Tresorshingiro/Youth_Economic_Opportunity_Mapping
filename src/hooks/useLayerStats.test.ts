import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

vi.mock('../lib/api', async (orig) => {
  const real = await orig<typeof import('../lib/api')>();
  return {
    ...real,
    countByDistrict: vi.fn(async (url: string) => {
      if (url.endsWith('/13')) throw new Error('timed out');
      return new Map([['12', 3]]);
    }),
    // The 4 MB snapshot is still downloading.
    fetchFoodBasket: vi.fn(() => new Promise(() => undefined)),
  };
});

import { useLayerStats } from './useLayerStats';

describe('useLayerStats (review #3)', () => {
  it('finishes loading the GeoHub counts without waiting for the food basket download', async () => {
    const { result } = renderHook(() => useLayerStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.stats.filter((s) => s.key !== 'food-basket')).toHaveLength(16);
    expect(result.current.stats.find((s) => s.key === 'restaurants')?.status).toBe('failed');
    expect(result.current.stats.find((s) => s.key === 'banks')?.byDistrict.get('12')).toBe(3);
    expect(result.current.foodBasket).toBeNull();
  });
});
