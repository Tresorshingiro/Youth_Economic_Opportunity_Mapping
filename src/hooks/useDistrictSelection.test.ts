import { describe, expect, it } from 'vitest';
import { parseDistrictParam } from './useDistrictSelection';

describe('parseDistrictParam', () => {
  it('accepts a two-digit district id', () => expect(parseDistrictParam('?district=12')).toBe('12'));
  it('rejects an encoded quote', () => expect(parseDistrictParam('?district=12%27')).toBeNull());
  it('rejects injection attempts', () => expect(parseDistrictParam("?district=12' OR 1=1")).toBeNull());
  it('is null when absent', () => expect(parseDistrictParam('')).toBeNull());
});
