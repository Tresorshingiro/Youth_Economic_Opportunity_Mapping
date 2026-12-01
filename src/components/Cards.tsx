import type { ReactNode } from 'react';
import { Clock, X } from 'lucide-react';

export function KpiCard({ label, value, sub, accent = false, loading = false }: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: boolean;
  loading?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden rounded-xl border border-line bg-card px-4 py-3.5 shadow-card ${accent ? 'pt-[15px]' : ''}`}>
      {accent && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-accent" />}
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</p>
      {loading ? (
        <div className="skeleton mt-2 h-7 w-24" />
      ) : (
        <p className={`tabular mt-1 text-[26px] font-semibold leading-tight tracking-tight ${accent ? 'text-accent-strong' : 'text-ink'}`}>{value}</p>
      )}
      {sub && !loading && <p className="tabular mt-0.5 truncate text-xs text-muted">{sub}</p>}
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
  return (
    <section className={`rounded-xl border border-line bg-card p-4 shadow-card ${className}`} aria-busy={loading}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {loading ? (
        <div className="space-y-2.5">
          {[90, 70, 82, 55, 64].map((w) => (
            <div key={w} className="skeleton h-3.5" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : (
        children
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
        className="grid h-5 w-5 place-items-center rounded-full transition hover:bg-accent hover:text-on-accent">
        <X size={12} aria-hidden />
      </button>
    </span>
  );
}
