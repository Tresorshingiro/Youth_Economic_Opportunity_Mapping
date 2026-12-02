import { useState } from 'react';
import { List, X } from 'lucide-react';

export type LegendItem = { color: string; label: string; shape?: 'square' | 'dot' };

/**
 * A legend button in the top-right corner, under the basemap button, styled like
 * the map's own buttons. Clicking it drops the legend down below it.
 */
export default function MapLegend({ title, items, note }: { title: string; items: LegendItem[]; note?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="absolute right-[15px] top-[57px] z-20 flex flex-col items-end">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Legend" title="Legend"
        className={`grid h-8 w-8 place-items-center bg-white text-[#6e6e6e] shadow-[0_1px_2px_rgba(0,0,0,0.3)] hover:bg-[#f3f3f3] hover:text-[#151515] ${open ? 'text-[#151515]' : ''}`}>
        {open ? <X size={16} aria-hidden /> : <List size={16} aria-hidden />}
      </button>
      {open && (
        <div role="region" aria-label={title}
          className="mt-2 w-max max-w-[240px] rounded-lg border border-line bg-card px-3 py-2.5 text-[11px] text-ink2 shadow-card">
          <p className="mb-1.5 font-semibold text-ink">{title}</p>
          <ul className="tabular space-y-1">
            {items.map((it) => (
              <li key={it.label} className="flex items-center gap-2">
                <span className={`inline-block h-3 w-3 shrink-0 border border-black/10 ${it.shape === 'dot' ? 'rounded-full' : 'rounded-sm'}`}
                  style={{ background: it.color }} />
                <span>{it.label}</span>
              </li>
            ))}
          </ul>
          {note && <p className="mt-1.5 text-muted">{note}</p>}
        </div>
      )}
    </div>
  );
}

/** One legend row per colour class: "low – high". */
export function rampItems(colors: readonly string[], edges: number[], fmt: (v: number) => string): LegendItem[] {
  return colors.map((color, i) => ({ color, label: `${fmt(edges[i])} – ${fmt(edges[i + 1] ?? edges[edges.length - 1])}` }));
}
