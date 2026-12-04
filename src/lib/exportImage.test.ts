import { describe, expect, it } from 'vitest';
import { fileName, footerText } from './exportImage';

describe('export image helpers', () => {
  const day = new Date('2026-12-04T10:00:00Z');
  it('names the file after the title and the date', () => {
    expect(fileName('Youth per district', day)).toBe('youth-per-district-2026-12-04.png');
    expect(fileName('Coffee trees per sector · Rusizi', day)).toBe('coffee-trees-per-sector-rusizi-2026-12-04.png');
    expect(fileName('Youth 16–30: NEET (%)', day)).toBe('youth-1630-neet-2026-12-04.png');
    expect(fileName('···', day)).toBe('export-2026-12-04.png');
  });
  it('signs the picture with the app and the date', () => {
    expect(footerText(day)).toBe('Youth Economic Opportunity Mapping · exported 4 Dec 2026');
  });
});
