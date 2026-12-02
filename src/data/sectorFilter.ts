import { LAYERS, SECTORS, type SectorId } from '../config/sectors';

/** What the Economy page shows: switched-on sectors, and layers switched off inside them. */
export interface SectorFilter {
  active: Set<SectorId>;
  hidden: Set<string>;
}

const layersOf = (id: SectorId) => LAYERS.filter((l) => l.sector === id).map((l) => l.key);

export const defaultFilter = (): SectorFilter => ({
  active: new Set(SECTORS.filter((s) => s.defaultOn).map((s) => s.id)),
  hidden: new Set(LAYERS.filter((l) => l.defaultHidden).map((l) => l.key)),
});

/** On, partly on (some of its layers switched off) or off. */
export function sectorState(f: SectorFilter, id: SectorId): 'on' | 'partly' | 'off' {
  if (!f.active.has(id)) return 'off';
  const keys = layersOf(id);
  const shown = keys.filter((k) => !f.hidden.has(k)).length;
  return shown === keys.length ? 'on' : shown === 0 ? 'off' : 'partly';
}

/** Off when anything of it shows; otherwise on, with all its layers. */
export function toggleSector(f: SectorFilter, id: SectorId): SectorFilter {
  const active = new Set(f.active);
  const hidden = new Set(f.hidden);
  if (sectorState(f, id) === 'off') {
    active.add(id);
    layersOf(id).forEach((k) => hidden.delete(k));
  } else {
    active.delete(id);
  }
  return { active, hidden };
}

/** One layer on or off. Picking a layer of a sector that is off shows that layer alone. */
export function toggleLayer(f: SectorFilter, key: string): SectorFilter {
  const sector = LAYERS.find((l) => l.key === key)?.sector;
  if (!sector) return f;
  const active = new Set(f.active);
  const hidden = new Set(f.hidden);
  if (!active.has(sector)) {
    active.add(sector);
    layersOf(sector).forEach((k) => (k === key ? hidden.delete(k) : hidden.add(k)));
  } else if (hidden.has(key)) {
    hidden.delete(key);
  } else {
    hidden.add(key);
    // The last layer switched off switches the sector off, so it can be switched back on in one click.
    if (layersOf(sector).every((k) => hidden.has(k))) {
      active.delete(sector);
      layersOf(sector).forEach((k) => hidden.delete(k));
    }
  }
  return { active, hidden };
}

/** Whether this sector is the only one shown. */
export const isOnly = (f: SectorFilter, id: SectorId) => f.active.size === 1 && f.active.has(id);

/**
 * A chip click: show this category alone (its layers as they start, so Bralirwa stays hidden inside Industry);
 * clicking the category already shown alone goes back to all categories.
 */
export function selectSector(f: SectorFilter, id: SectorId): SectorFilter {
  if (isOnly(f, id)) return defaultFilter();
  return { active: new Set([id]), hidden: new Set(LAYERS.filter((l) => l.sector === id && l.defaultHidden).map((l) => l.key)) };
}

/** Only this sector, with all its layers. */
export function onlySector(id: SectorId): SectorFilter {
  return { active: new Set([id]), hidden: new Set() };
}

/** Whether a layer is drawn under this filter. */
export const layerShown = (f: SectorFilter, key: string) => {
  const sector = LAYERS.find((l) => l.key === key)?.sector;
  return !!sector && f.active.has(sector) && !f.hidden.has(key);
};

export const isDefault = (f: SectorFilter) => {
  const d = defaultFilter();
  const same = <T,>(a: Set<T>, b: Set<T>) => a.size === b.size && [...a].every((x) => b.has(x));
  return same(f.active, d.active) && same(f.hidden, d.hidden);
};
