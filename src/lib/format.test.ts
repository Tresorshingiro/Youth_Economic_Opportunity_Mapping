import { describe, expect, it } from 'vitest';
import { compact, fmt, pct } from './format';

describe('fmt', () => {
  it('groups thousands', () => expect(fmt(312340)).toBe('312,340'));
});

describe('compact', () => {
  it('uses k for thousands with one decimal', () => expect(compact(312340)).toBe('312.3k'));
  it('uses M for millions with two decimals', () => expect(compact(3638531)).toBe('3.64M'));
  it('leaves small numbers alone', () => expect(compact(950)).toBe('950'));
});

describe('pct', () => {
  it('formats a share with one decimal', () => expect(pct(1909676, 3638531)).toBe('52.5%'));
  it('returns a dash for a zero whole', () => expect(pct(1, 0)).toBe('–'));
});
