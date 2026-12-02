import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Clock } from 'lucide-react';
import { LAYERS, PENDING_SECTORS, SECTORS, type SectorId } from '../config/sectors';
import { compact } from '../lib/format';
import { SECTOR_COLORS, useTheme } from '../theme';

interface Props {
  active: Set<SectorId>;
  /** A click shows this category alone; Ctrl/⌘-click (`add`) adds or removes it instead. */
  onSelect: (id: SectorId, add: boolean) => void;
  /** Back to every category. */
  onAll: () => void;
  hiddenLayers: Set<string>;
  onToggleLayer: (key: string) => void;
  failed: string[];
  counts: Partial<Record<SectorId, number>>;
  /** Newest edit in the food basket data. */
  updatedDate?: string;
}

export default function SectorChips({ active, onSelect, onAll, hiddenLayers, onToggleLayer, failed, counts, updatedDate }: Props) {
  const { mode } = useTheme();
  const [open, setOpen] = useState<SectorId | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const allOn = SECTORS.every((s) => active.has(s.id));
  const total = SECTORS.some((s) => counts[s.id] !== undefined) ? SECTORS.reduce((a, s) => a + (counts[s.id] ?? 0), 0) : undefined;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(null);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={wrap} className="flex items-center gap-2 max-sm:-mx-3 max-sm:overflow-x-auto max-sm:px-3 max-sm:pb-1 sm:flex-wrap [scrollbar-width:none]" role="group" aria-label="Opportunity categories">
      <button type="button" aria-pressed={allOn} onClick={onAll}
        className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-medium shadow-sm transition ${allOn ? 'border-accent bg-accent text-on-accent' : 'border-line bg-card text-ink hover:bg-surface'}`}>
        All categories
        {total !== undefined && <span className={`tabular ml-2 text-xs font-normal ${allOn ? 'opacity-80' : 'text-muted'}`}>{compact(total)}</span>}
      </button>
      {SECTORS.map((s) => {
        const on = active.has(s.id);
        const alone = !allOn && on;
        const color = SECTOR_COLORS[s.id][mode];
        const layers = LAYERS.filter((l) => l.sector === s.id);
        const broken = layers.filter((l) => failed.includes(l.key));
        const count = counts[s.id];
        return (
          <div key={s.id} className="relative shrink-0">
            <div className={`flex items-center rounded-full border text-[13px] shadow-sm transition ${on ? 'border-line bg-card' : 'border-dashed border-line bg-transparent opacity-60 hover:opacity-90'}`}
              style={alone ? { borderColor: color, boxShadow: `0 0 0 1px ${color}` } : undefined}>
              <button type="button" aria-pressed={!allOn && on} onClick={(e) => onSelect(s.id, e.ctrlKey || e.metaKey)}
                title={`Show only ${s.label} (Ctrl/⌘-click to add or remove)`}
                className="flex items-center gap-2 whitespace-nowrap rounded-l-full py-1.5 pl-3 pr-2 font-medium text-ink">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full ring-2 ring-white/60" style={{ background: color }} />
                {s.label}
                {count !== undefined && <span className="tabular text-xs font-normal text-muted">{compact(count)}</span>}
              </button>
              {broken.length > 0 && (
                <span role="img" aria-label={`${broken.map((b) => b.title).join(', ')} could not be loaded`}
                  title={`${broken.map((b) => b.title).join(', ')} could not be loaded`} className="text-amber-500">
                  <AlertTriangle size={14} aria-hidden />
                </span>
              )}
              <button type="button" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}
                aria-label={`Show ${s.label} layers`} className="rounded-r-full py-1.5 pl-1 pr-2.5 text-muted hover:text-ink">
                <ChevronDown size={14} aria-hidden className={`transition ${open === s.id ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {open === s.id && (
              <div className="z-40 rounded-xl border border-line bg-card p-2 shadow-card max-sm:fixed max-sm:inset-x-3 max-sm:bottom-3 max-sm:max-h-[60vh] max-sm:overflow-y-auto max-sm:shadow-[0_-8px_32px_rgba(15,23,42,0.25)] sm:absolute sm:left-0 sm:mt-2 sm:w-72">
                <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{s.label} layers</p>
                {layers.map((l) => {
                  const label = l.source.kind === 'foodBasket' && updatedDate ? `${l.title} · updated ${updatedDate}` : l.title;
                  const isFailed = failed.includes(l.key);
                  return (
                    <label key={l.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-ink2 hover:bg-surface">
                      <input type="checkbox" checked={!hiddenLayers.has(l.key)} onChange={() => onToggleLayer(l.key)}
                        className="h-4 w-4 rounded border-line accent-[var(--accent)]" aria-label={label} />
                      <span className="flex-1">{label}</span>
                      {isFailed && <AlertTriangle size={13} className="text-amber-500" aria-hidden />}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      <span className="group relative inline-flex shrink-0 cursor-help items-center gap-1.5 whitespace-nowrap rounded-full border border-dashed border-line px-3 py-1.5 text-[13px] text-muted" tabIndex={0}>
        <Clock size={13} aria-hidden />
        {PENDING_SECTORS.length} categories · data pending
        <span role="tooltip" className="pointer-events-none z-40 hidden whitespace-normal rounded-xl max-sm:fixed max-sm:inset-x-3 max-sm:bottom-3 sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-72 border border-line bg-card p-3 text-xs leading-relaxed text-ink2 shadow-card group-hover:block group-focus:block">
          <b className="mb-1 block text-ink">Not yet published</b>
          {PENDING_SECTORS.join(' · ')}
        </span>
      </span>
    </div>
  );
}
