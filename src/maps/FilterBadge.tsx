import { Filter, X } from 'lucide-react';

/**
 * Shows, at the top of a map, that it is filtered and to what ("Filtered: Gasabo"), with a button that clears
 * it. Nothing is shown when nothing is picked.
 */
export default function FilterBadge({ label, onClear }: { label: string | null; onClear?: () => void }) {
  if (!label) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[15px] z-20 flex max-w-[calc(100%-8rem)] -translate-x-1/2 justify-center">
      <div role="status" aria-label={`Map filtered to ${label}`}
        className="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 py-1 pl-2.5 pr-1 text-xs text-amber-950 shadow-card dark:border-amber-700 dark:bg-amber-950 dark:text-amber-50">
        <Filter size={12} className="shrink-0" aria-hidden />
        <span className="truncate">Filtered: <b className="font-semibold">{label}</b></span>
        {onClear ? (
          <button type="button" onClick={onClear} aria-label="Clear the filter" title="Show all of Rwanda"
            className="grid h-5 w-5 shrink-0 place-items-center rounded-full hover:bg-amber-200/70 dark:hover:bg-amber-800/70">
            <X size={12} aria-hidden />
          </button>
        ) : <span className="w-1.5" />}
      </div>
    </div>
  );
}
