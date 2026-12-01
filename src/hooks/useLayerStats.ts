import { useEffect, useState } from 'react';
import { LAYERS } from '../config/sectors';
import type { LayerStats } from '../data/economy';
import { AuthExpiredError, SERVICES, countByDistrict, fetchFoodBasket, type FoodBasket } from '../lib/api';

interface Loaded {
  stats: LayerStats[];
  foodBasket: FoodBasket | null;
}

let cache: Promise<Loaded> | null = null;

/**
 * Per-district counts for every layer: server-side statistics for the GeoHub
 * layers (one small query each, in parallel) and a client-side count for the
 * food basket snapshot. A layer that fails is marked `failed`, never thrown.
 */
async function load(): Promise<Loaded> {
  let foodBasket: FoodBasket | null = null;
  const results = await Promise.allSettled(
    LAYERS.map(async (l): Promise<Map<string, number>> => {
      if (l.source.kind === 'service') return countByDistrict(`${SERVICES.opportunities}/${l.source.id}`);
      foodBasket = await fetchFoodBasket();
      const m = new Map<string, number>();
      for (const f of foodBasket.features) {
        const id = f.properties.district_id;
        if (id) m.set(id, (m.get(id) ?? 0) + 1);
      }
      return m;
    }),
  );
  if (results.some((r) => r.status === 'rejected' && r.reason instanceof AuthExpiredError)) throw new AuthExpiredError();
  return {
    stats: results.map((r, i) => ({
      key: LAYERS[i].key,
      status: r.status === 'fulfilled' ? 'ok' : 'failed',
      byDistrict: r.status === 'fulfilled' ? r.value : new Map(),
    })),
    foodBasket,
  };
}

export function useLayerStats(): Loaded & { loading: boolean } {
  const [state, setState] = useState<Loaded>({ stats: [], foodBasket: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    if (!cache) {
      cache = load();
      cache.catch(() => (cache = null));
    }
    cache
      .then((s) => live && setState(s))
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);

  return { ...state, loading };
}
