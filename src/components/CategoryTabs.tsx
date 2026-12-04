import { AlertTriangle, LayoutGrid } from 'lucide-react';
import { LAYERS, SECTORS, type SectorId } from '../config/sectors';
import { compact } from '../lib/format';
import { SECTOR_COLORS, useTheme } from '../theme';

interface Props {
  /** Open category; null for the Overview. */
  tab: SectorId | null;
  counts: Partial<Record<SectorId, number>>;
  failed: string[];
  onTab: (tab: SectorId | null) => void;
}

/** Overview plus one tab per category with data. */
export default function CategoryTabs({ tab, counts, failed, onTab }: Props) {
  const { mode } = useTheme();
  const total = SECTORS.some((s) => counts[s.id] !== undefined) ? SECTORS.reduce((a, s) => a + (counts[s.id] ?? 0), 0) : undefined;
  const base = 'relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-2.5 pt-2 text-[13px] font-medium transition';

  return (
    <div className="flex items-end gap-1 border-b border-line max-sm:-mx-3 max-sm:overflow-x-auto max-sm:px-3 [scrollbar-width:none] sm:flex-wrap print:hidden">
      <div role="tablist" aria-label="Opportunity categories" className="contents">
        <button type="button" role="tab" aria-selected={tab === null} onClick={() => onTab(null)}
          className={`${base} ${tab === null ? 'text-ink' : 'text-muted hover:text-ink'}`}>
          <LayoutGrid size={14} aria-hidden className={tab === null ? 'text-accent' : ''} />
          Overview
          {total !== undefined && <span className="tabular text-xs font-normal text-muted">{compact(total)}</span>}
          {tab === null && <span aria-hidden className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-accent" />}
        </button>
        {SECTORS.map((s) => {
          const on = tab === s.id;
          const color = SECTOR_COLORS[s.id][mode];
          const broken = LAYERS.filter((l) => l.sector === s.id && failed.includes(l.key));
          const count = counts[s.id];
          return (
            <button key={s.id} type="button" role="tab" aria-selected={on} onClick={() => onTab(s.id)} title={`${s.label}: where its opportunities are mapped, per district`}
              className={`${base} ${on ? 'text-ink' : 'text-muted hover:text-ink'}`}>
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: color }} />
              {s.label}
              {count !== undefined && <span className="tabular text-xs font-normal text-muted">{compact(count)}</span>}
              {broken.length > 0 && (
                <span role="img" aria-label={`${broken.map((b) => b.title).join(', ')} could not be loaded`}
                  title={`${broken.map((b) => b.title).join(', ')} could not be loaded`} className="text-amber-500">
                  <AlertTriangle size={13} aria-hidden />
                </span>
              )}
              {on && <span aria-hidden className="absolute inset-x-2 -bottom-px h-[2px] rounded-full" style={{ background: color }} />}
            </button>
          );
        })}
      </div>

    </div>
  );
}
