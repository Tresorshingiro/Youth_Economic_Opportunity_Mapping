import { LAYERS } from '../config/sectors';
import type { LayerStats } from './economy';

/**
 * Mapped economic opportunities per district, summed over the layers the Economic page counts by default
 * (Bralirwa selling points are left out, as there). Layers that failed to load count as nothing.
 */
export function opportunitiesByDistrict(stats: LayerStats[]): Map<string, number> {
  const counted = new Set(LAYERS.filter((l) => !l.defaultHidden).map((l) => l.key));
  const out = new Map<string, number>();
  for (const s of stats) {
    if (s.status !== 'ok' || !counted.has(s.key)) continue;
    for (const [id, n] of s.byDistrict) out.set(id, (out.get(id) ?? 0) + n);
  }
  return out;
}

/** n per 1,000 youth; null when there are no youth to divide by. */
export const perThousand = (n: number, youth: number): number | null => (youth > 0 ? (n / youth) * 1000 : null);
