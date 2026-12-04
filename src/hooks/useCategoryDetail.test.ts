import { describe, expect, it } from 'vitest';
import { stationStatus, tradeType } from './useCategoryDetail';

describe('tradeType', () => {
  it('gives each trade centre type one spelling', () => {
    expect(['With market', 'With Market', ' with  market'].map(tradeType)).toEqual(['With market', 'With market', 'With market']);
    expect(['Without market', 'Withouth market', 'Withouth', 'Without Market'].map(tradeType)).toEqual(Array(4).fill('Without market'));
    expect(tradeType('')).toBe('Not recorded');
  });
});

describe('stationStatus', () => {
  it('reads the spellings of a working station as one status', () => {
    expect(stationStatus('Fonctional')).toBe('Functional');
    expect(stationStatus('under construction ')).toBe('Under construction');
  });
});
