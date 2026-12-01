const grouped = new Intl.NumberFormat('en-US');

/** Whole number with thousands separators: 312340 → "312,340". */
export function fmt(n: number): string {
  return grouped.format(Math.round(n));
}

/** Short form for KPIs and chart labels: 312340 → "312.3k", 3638531 → "3.64M". */
export function compact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${trim((n / 1_000_000).toFixed(2))}M`;
  if (abs >= 1_000) return `${trim((n / 1_000).toFixed(1))}k`;
  return fmt(n);
}

/** Share of a whole as a percentage; a dash when the whole is zero. */
export function pct(part: number, whole: number, digits = 1): string {
  if (!whole) return '–';
  return `${((part / whole) * 100).toFixed(digits)}%`;
}

function trim(s: string): string {
  return s.replace(/\.0+$/, '');
}
