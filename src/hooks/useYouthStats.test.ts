import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

vi.mock('../lib/api', async (orig) => {
  const real = await orig<typeof import('../lib/api')>();
  return {
    ...real,
    queryAll: vi.fn(async (url: string) => {
      if (url.includes('/neet/')) throw new Error('service down');
      if (url.includes('/labor_force/')) return [{ unemployment_rate: 21, labour_force: 2072570, date_unemployment: '23-Aug' }];
      return [];
    }),
  };
});

import { useYouthStats } from './useYouthStats';

describe('useYouthStats', () => {
  it('loads each statistics table on its own, so one failure leaves the others', async () => {
    const { result } = renderHook(() => useYouthStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.labour?.latest?.unemploymentRate).toBe(21);
    expect(result.current.neet).toBeNull();
    expect(result.current.failed).toEqual(['neet']);
    expect(result.current.ict).not.toBeNull();
  });
});
