import { useEffect, useState, type RefObject } from 'react';
import { Filter, X } from 'lucide-react';

interface Props {
  /** What is filtered, e.g. ['Gicumbi', '21–25', 'Female']; nothing shows when empty. */
  filters: string[];
  onClear: () => void;
  /** The page's own filter controls: the pill shows only once they have scrolled out of view. */
  watch: RefObject<HTMLElement>;
}

/** Height of the sticky top bar, which hides whatever scrolls under it. */
const TOP_BAR = 64;

/**
 * A pill at the bottom of the screen naming the filters in force, with a button that clears them, so a reader
 * deep in the charts need not scroll back to the top.
 */
export default function FloatingClear({ filters, onClear, watch }: Props) {
  const [controlsHidden, setControlsHidden] = useState(false);

  useEffect(() => {
    const el = watch.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setControlsHidden(!e.isIntersecting), { rootMargin: `-${TOP_BAR}px 0px 0px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, [watch]);

  const show = controlsHidden && filters.length > 0;

  return (
    <div aria-hidden={!show}
      className={`pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3 transition duration-200 ${show ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`}>
      <div role="status" className={`flex max-w-full items-center gap-2 rounded-full border border-line bg-card/95 py-1.5 pl-3.5 pr-1.5 text-sm shadow-lg backdrop-blur ${show ? 'pointer-events-auto' : ''}`}>
        <Filter size={14} className="shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 truncate text-ink2">
          Filtered: <b className="font-semibold text-ink">{filters.join(' · ')}</b>
        </span>
        <button type="button" onClick={onClear} tabIndex={show ? 0 : -1}
          className="flex shrink-0 items-center gap-1 rounded-full bg-accent px-3 py-2 text-xs sm:py-1 font-medium text-on-accent transition hover:bg-accent-strong">
          <X size={13} aria-hidden /> Clear filters
        </button>
      </div>
    </div>
  );
}
