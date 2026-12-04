import { useRef, useState, type ReactNode } from 'react';
import type { ECharts } from 'echarts/core';
import ExportMenu from './ExportMenu';
import { ChartExportContext, chartCanvas } from './chartExport';
import { Clock, X } from 'lucide-react';

export function KpiCard({ label, value, sub, accent = false, loading = false, icon, footer, title }: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: boolean;
  loading?: boolean;
  /** Small icon beside the label. */
  icon?: ReactNode;
  /** A compact visual under the figures (e.g. a share bar). */
  footer?: ReactNode;
  /** Hover text explaining where the figure comes from. */
  title?: string;
}) {
  return (
    <div title={title} className={`relative flex flex-col overflow-hidden rounded-xl border border-line bg-card px-3 py-3 shadow-card sm:px-4 sm:py-3.5 ${accent ? 'pt-[13px] sm:pt-[15px]' : ''}`}>
      {accent && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-accent" />}
      <p className="flex min-w-0 items-start gap-1.5 text-[10px] leading-snug font-semibold uppercase tracking-[0.06em] text-muted sm:text-[11px] sm:tracking-[0.08em]">
        {icon && <span aria-hidden className="shrink-0 text-accent">{icon}</span>}
        {/* Phones: up to two lines, so a long label is read whole; wider cards keep one line. */}
        <span className="line-clamp-2 min-w-0 sm:truncate">{label}</span>
      </p>
      {loading ? (
        <div className="skeleton mt-2 h-7 w-24" />
      ) : (
        <p className={`tabular mt-1 truncate text-[21px] font-semibold sm:text-[26px] leading-tight tracking-tight ${accent ? 'text-accent-strong' : 'text-ink'}`}>{value}</p>
      )}
      {sub && !loading && <p className="tabular mt-0.5 line-clamp-3 text-[11px] text-muted sm:truncate sm:text-xs">{sub}</p>}
      {footer && !loading && <div className="mt-auto pt-2.5">{footer}</div>}
    </div>
  );
}

/** A thin bar split into coloured shares, largest first. */
export function ShareBar({ parts, label }: { parts: { key: string; value: number; color: string; name: string }[]; label: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (total <= 0) return <div className="h-1.5 rounded-full bg-surface" aria-hidden />;
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface" role="img" aria-label={label}>
      {parts.filter((p) => p.value > 0).map((p) => (
        <span key={p.key} title={`${p.name}: ${Math.round((p.value / total) * 1000) / 10}%`}
          style={{ width: `${(p.value / total) * 100}%`, background: p.color }} className="h-full first:rounded-l-full last:rounded-r-full" />
      ))}
    </div>
  );
}

export function ChartCard({ title, subtitle, action, children, loading = false, className = '' }: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  loading?: boolean;
  className?: string;
}) {
  // The chart inside (if any) registers itself, so the card can offer it as an image with its title.
  const [chart, setChart] = useState<ECharts | null>(null);
  const subRef = useRef<HTMLParagraphElement>(null);
  return (
    <section className={`min-w-0 rounded-xl border border-line bg-card p-3 shadow-card sm:p-4 ${className}`} aria-busy={loading}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          {subtitle && <p ref={subRef} className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        <div className="ml-auto flex items-start gap-1.5">
          {action}
          {chart && !loading && (
            <ExportMenu title={title} make={() => chartCanvas(chart, title, subRef.current?.textContent?.replace(/\s*·\s*click (a bar |a row |)to (filter|pick[^·]*)/gi, '').trim() || undefined)} />
          )}
        </div>
      </div>
      {loading ? (
        <div className="space-y-2.5">
          {[90, 70, 82, 55, 64].map((w) => (
            <div key={w} className="skeleton h-3.5" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : (
        <ChartExportContext.Provider value={setChart}>{children}</ChartExportContext.Provider>
      )}
    </section>
  );
}

/** Placeholder for an indicator the methodology asks for but no layer provides yet. */
export function PendingCard({ title, indicator }: { title: string; indicator: string }) {
  return (
    <section className="rounded-xl border border-dashed border-line bg-card/60 p-4">
      <div className="flex items-center gap-2">
        <Clock size={15} className="text-muted" aria-hidden />
        <h3 className="text-sm font-semibold text-ink2">{title}</h3>
        <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">Data pending</span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">{indicator}</p>
    </section>
  );
}

export function FilterPill({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft py-1 pl-3 pr-1 text-sm font-medium text-accent-strong">
      Filtered: {label}
      <button type="button" onClick={onClear} aria-label={`Clear filter ${label}`}
        className="tap grid h-5 w-5 place-items-center rounded-full transition hover:bg-accent hover:text-on-accent">
        <X size={12} aria-hidden />
      </button>
    </span>
  );
}
