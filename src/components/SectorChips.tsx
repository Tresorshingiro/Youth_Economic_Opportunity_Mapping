import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Clock } from 'lucide-react';
import { LAYERS, PENDING_SECTORS, SECTORS, type SectorId } from '../config/sectors';
import { compact } from '../lib/format';
import { SECTOR_COLORS, useTheme } from '../theme';

interface Props {
  active: Set<SectorId>;
  onToggle: (id: SectorId) => void;
  hiddenLayers: Set<string>;
  onToggleLayer: (key: string) => void;
  failed: string[];
  counts: Partial<Record<SectorId, number>>;
  snapshotDate?: string;
}

export default function SectorChips({ active, onToggle, hiddenLayers, onToggleLayer, failed, counts, snapshotDate }: Props) {
  const { mode } = useTheme();
  const [open, setOpen] = useState<SectorId | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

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
    <div ref={wrap} className="flex flex-wrap items-center gap-2" role="group" aria-label="Economic sectors">
      {SECTORS.map((s) => {
        const on = active.has(s.id);
        const color = SECTOR_COLORS[s.id][mode];
        const layers = LAYERS.filter((l) => l.sector === s.id);
        const broken = layers.filter((l) => failed.includes(l.key));
        const count = counts[s.id];
        return (
          <div key={s.id} className="relative">
            <div className={`flex items-center rounded-full border text-[13px] shadow-sm transition ${on ? 'border-line bg-card' : 'border-dashed border-line bg-transparent opacity-60 hover:opacity-90'}`}>
              <button type="button" aria-pressed={on} onClick={() => onToggle(s.id)}
                className="flex items-center gap-2 rounded-l-full py-1.5 pl-3 pr-2 font-medium text-ink">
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
              <div className="absolute left-0 z-40 mt-2 w-72 rounded-xl border border-line bg-card p-2 shadow-card">
                <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{s.label} layers</p>
                {layers.map((l) => {
                  const label = l.source.kind === 'foodBasket' ? `${l.title} · snapshot ${snapshotDate ?? ''}`.trim() : l.title;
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

      <span className="group relative inline-flex cursor-help items-center gap-1.5 rounded-full border border-dashed border-line px-3 py-1.5 text-[13px] text-muted" tabIndex={0}>
        <Clock size={13} aria-hidden />
        {PENDING_SECTORS.length} sectors · data pending
        <span role="tooltip" className="pointer-events-none absolute left-0 top-full z-40 mt-2 hidden w-72 rounded-xl border border-line bg-card p-3 text-xs leading-relaxed text-ink2 shadow-card group-hover:block group-focus:block">
          <b className="mb-1 block text-ink">Not yet published on GeoHub</b>
          {PENDING_SECTORS.join(' · ')}
        </span>
      </span>
    </div>
  );
}
