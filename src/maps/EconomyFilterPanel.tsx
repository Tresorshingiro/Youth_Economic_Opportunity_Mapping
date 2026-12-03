import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { LAYERS, SECTORS, type LayerDef, type SectorId } from '../config/sectors';
import type { LayerStyle } from './layerStyle';
import { defaultFilter, isDefault, onlySector, sectorState, toggleLayer, toggleSector, type SectorFilter } from '../data/sectorFilter';
import { compact, fmt } from '../lib/format';
import { SECTOR_COLORS, type Mode } from '../theme';

interface Props {
  filter: SectorFilter;
  onChange: (f: SectorFilter) => void;
  /** Records per sector and per layer in the current scope (Rwanda or the picked district). */
  sectorCounts: Partial<Record<SectorId, number>>;
  layerCounts: Map<string, number>;
  shown: number;
  total: number;
  scopeLabel: string;
  failed: string[];
  mode: Mode;
  clustered: boolean;
  onClustered: (v: boolean) => void;
  showDistricts: boolean;
  onShowDistricts: (v: boolean) => void;
  /** In a category's own tab: each layer's colour and marker shape (the legend then lists the layers open). */
  styleOf?: (def: LayerDef) => LayerStyle;
}

/** A layer's marker as the map draws it, filled when on and outlined when off. */
function Marker({ style, on }: { style: LayerStyle; on: boolean }) {
  const fill = on ? style.color : 'none';
  const common = { fill, stroke: style.color, strokeWidth: 1.6 };
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0">
      {style.shape === 'square' && <rect x="2" y="2" width="8" height="8" {...common} />}
      {style.shape === 'diamond' && <path d="M6 1 L11 6 L6 11 L1 6 Z" {...common} />}
      {style.shape === 'triangle' && <path d="M6 1.5 L11 10.5 L1 10.5 Z" {...common} />}
      {style.shape === 'star' && <path d="M6 0.8 L7.4 4.4 L11.3 4.5 L8.3 6.9 L9.4 10.7 L6 8.5 L2.6 10.7 L3.7 6.9 L0.7 4.5 L4.6 4.4 Z" {...common} />}
      {style.shape === 'circle' && <circle cx="6" cy="6" r="4.2" {...common} />}
    </svg>
  );
}

/** A swatch that is the check box: filled when on, half-filled when partly on, a ring when off. */
function Swatch({ state, color, small = false }: { state: 'on' | 'partly' | 'off'; color: string; small?: boolean }) {
  const size = small ? 8 : 11;
  return (
    <span aria-hidden className="inline-block shrink-0 rounded-full transition"
      style={{
        width: size,
        height: size,
        background: state === 'on' ? color : state === 'partly' ? `linear-gradient(90deg, ${color} 50%, transparent 50%)` : 'transparent',
        boxShadow: `inset 0 0 0 1.5px ${color}`,
      }} />
  );
}

/**
 * The map's legend, which is also its filter (as in School_report): a sector per row with its colour and count,
 * its layers underneath. Kept in step with the sector chips above the map.
 */
export default function EconomyFilterPanel(p: Props) {
  // Folded at first, so the map shows in full; one click opens the legend and its filters.
  const [open, setOpen] = useState(false);
  // A category tab colours by layer: its category starts opened, so the legend explains every colour on the map.
  const [expanded, setExpanded] = useState<SectorId | null>(() =>
    p.styleOf ? SECTORS.find((s) => sectorState(p.filter, s.id) !== 'off')?.id ?? null : null);

  return (
    <div className="w-[min(248px,calc(100vw-5.5rem))] overflow-hidden rounded-xl border border-line bg-card text-ink2 shadow-[0_8px_24px_rgba(15,23,42,0.18)]">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
        <span>
          <span className="block text-[12px] font-semibold text-ink">Opportunities</span>
          <span className="block text-[10.5px] text-muted">{p.scopeLabel}</span>
        </span>
        <span className="flex items-center gap-2 text-muted">
          <span className="tabular rounded-md bg-surface px-1.5 py-0.5 text-[10.5px]" title={`${fmt(p.shown)} of ${fmt(p.total)} records shown`}>
            {compact(p.shown)} / {compact(p.total)}
          </span>
          <ChevronDown size={14} aria-hidden className={`transition-transform ${open ? '' : '-rotate-90'}`} />
        </span>
      </button>

      {open && (
        <div className="border-t border-line">
          <ul className="max-h-[min(40vh,420px)] sm:max-h-[min(46vh,420px)] overflow-y-auto px-1.5 py-1.5" aria-label="Categories on the map">
            {SECTORS.map((s) => {
              const state = sectorState(p.filter, s.id);
              const color = SECTOR_COLORS[s.id][p.mode];
              const layers = LAYERS.filter((l) => l.sector === s.id);
              const broken = layers.some((l) => p.failed.includes(l.key));
              const isOpen = expanded === s.id;
              return (
                <li key={s.id}>
                  <div className="group flex items-center rounded-md hover:bg-surface">
                    <button type="button" role="checkbox" aria-checked={state === 'on' ? true : state === 'partly' ? 'mixed' : false}
                      onClick={() => p.onChange(toggleSector(p.filter, s.id))} title={state === 'off' ? `Show ${s.label}` : `Hide ${s.label}`}
                      className={`flex min-w-0 flex-1 items-center gap-2 px-1.5 py-1 text-left text-[11.5px] font-medium ${state === 'off' ? 'text-muted' : 'text-ink'}`}>
                      <Swatch state={state} color={color} />
                      <span className={`truncate ${state === 'off' ? 'line-through decoration-1' : ''}`}>{s.label}</span>
                      {broken && <AlertTriangle size={11} className="shrink-0 text-amber-500" aria-label="A layer could not be loaded" />}
                    </button>
                    <button type="button" onClick={() => p.onChange(onlySector(s.id))} title={`Show only ${s.label}`}
                      className="hidden rounded px-1 text-[10px] font-semibold uppercase tracking-wide text-accent hover:bg-card group-hover:block group-focus-within:block">
                      Only
                    </button>
                    <span className="tabular w-10 shrink-0 pr-1 text-right text-[10.5px] text-muted">{compact(p.sectorCounts[s.id] ?? 0)}</span>
                    {layers.length > 1 ? (
                      <button type="button" onClick={() => setExpanded(isOpen ? null : s.id)} aria-expanded={isOpen}
                        aria-label={`${s.label} layers`} className="rounded p-0.5 text-muted hover:text-ink">
                        <ChevronRight size={13} aria-hidden className={`transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                      </button>
                    ) : <span className="w-[17px]" />}
                  </div>
                  {isOpen && (
                    <ul className="mb-1 ml-3 border-l border-line pl-1.5">
                      {layers.map((l) => {
                        const on = p.filter.active.has(s.id) && !p.filter.hidden.has(l.key);
                        return (
                          <li key={l.key}>
                            <button type="button" role="checkbox" aria-checked={on} onClick={() => p.onChange(toggleLayer(p.filter, l.key))}
                              className={`flex w-full items-center gap-2 rounded-md px-1.5 py-[3px] text-left text-[11px] hover:bg-surface ${on ? 'text-ink2' : 'text-muted'}`}>
                              {p.styleOf ? <Marker style={p.styleOf(l)} on={on} /> : <Swatch state={on ? 'on' : 'off'} color={color} small />}
                              <span className={`flex-1 truncate ${on ? '' : 'line-through decoration-1'}`}>{l.title}</span>
                              <span className="tabular text-[10.5px] text-muted">{compact(p.layerCounts.get(l.key) ?? 0)}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between gap-2 border-t border-line px-2.5 py-2">
            <div className="flex gap-0.5 rounded-md bg-surface p-0.5" role="radiogroup" aria-label="Show opportunities as">
                {([[true, 'Clusters'], [false, 'Points']] as const).map(([v, label]) => (
                  <button key={label} type="button" role="radio" aria-checked={p.clustered === v} onClick={() => p.onClustered(v)}
                    className={`rounded px-2 py-0.5 text-[10.5px] ${p.clustered === v ? 'bg-card font-medium text-ink shadow-sm' : 'text-ink2 hover:text-ink'}`}>
                    {label}
                  </button>
                ))}
            </div>
            <div className="flex items-center gap-2.5">
              <label className="flex cursor-pointer items-center gap-1.5 text-[10.5px] text-ink2">
                <input type="checkbox" checked={p.showDistricts} onChange={(e) => p.onShowDistricts(e.target.checked)}
                  className="h-3 w-3 accent-[var(--accent)]" />
                Districts
              </label>
              {!isDefault(p.filter) && (
                <button type="button" onClick={() => p.onChange(defaultFilter())} className="text-[10.5px] font-medium text-accent hover:underline">
                  Reset
                </button>
              )}
            </div>
          </div>
          <p className="border-t border-line px-3 py-1.5 text-[10.5px] leading-snug text-muted">
            {p.clustered
              ? 'A circle groups nearby sites; click it to zoom in.'
              : 'Every site as a dot.'} Names show when you zoom in close.
          </p>
        </div>
      )}
    </div>
  );
}
