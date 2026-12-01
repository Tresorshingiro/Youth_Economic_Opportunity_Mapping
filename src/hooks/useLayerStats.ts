import { useEffect, useState } from 'react';
import { LAYERS } from '../config/sectors';
import type { LayerStats } from '../data/economy';
import { AuthExpiredError, SERVICES, countByDistrict, fetchFoodBasket, type FoodBasket } from '../lib/api';

let statsCache: Promise<LayerStats[]> | null = null;
let basketCache: Promise<FoodBasket> | null = null;

/** One small statistics query per GeoHub layer, in parallel; a failure marks only that layer. */
async function loadServiceStats(): Promise<LayerStats[]> {
  const defs = LAYERS.filter((l) => l.source.kind === 'service');
  const results = await Promise.allSettled(
    defs.map((l) => countByDistrict(`${SERVICES.opportunities}/${l.source.kind === 'service' ? l.source.id : 0}`)),
  );
  if (results.some((r) => r.status === 'rejected' && r.reason instanceof AuthExpiredError)) throw new AuthExpiredError();
  return results.map((r, i) => ({
    key: defs[i].key,
    status: r.status === 'fulfilled' ? 'ok' : 'failed',
    byDistrict: r.status === 'fulfilled' ? r.value : new Map(),
  }));
}

function basketStats(fb: FoodBasket): LayerStats {
  const m = new Map<string, number>();
  for (const f of fb.features) {
    const id = f.properties.district_id;
    if (id) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return { key: 'food-basket', status: 'ok', byDistrict: m };
}

/**
 * Per-district counts for every layer. The GeoHub counts and the (much larger)
 * food basket snapshot load independently: the page is ready as soon as the
 * counts are in, and the food basket joins when its download finishes.
 */
export function useLayerStats(): { stats: LayerStats[]; foodBasket: FoodBasket | null; loading: boolean } {
  const [service, setService] = useState<LayerStats[]>([]);
  const [basket, setBasket] = useState<{ fb: FoodBasket; stats: LayerStats } | { failed: true } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    if (!statsCache) {
      statsCache = loadServiceStats();
      statsCache.catch(() => (statsCache = null));
    }
    if (!basketCache) {
      basketCache = fetchFoodBasket();
      basketCache.catch(() => (basketCache = null));
    }
    statsCache
      .then((s) => live && setService(s))
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    basketCache
      .then((fb) => live && setBasket({ fb, stats: basketStats(fb) }))
      .catch(() => live && setBasket({ failed: true }));
    return () => {
      live = false;
    };
  }, []);

  const foodBasket = basket && 'fb' in basket ? basket.fb : null;
  const extra: LayerStats[] =
    basket === null ? [] : 'fb' in basket ? [basket.stats] : [{ key: 'food-basket', status: 'failed', byDistrict: new Map() }];
  return { stats: [...service, ...extra], foodBasket, loading };
}
