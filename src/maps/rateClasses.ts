import type { LegendItem } from './MapLegend';

/** A fixed class: values from `min` up to (not including) `max` share one colour. */
export interface RateClass {
  min: number;
  max: number;
  color: string;
  /** The top class always reads `min% and above` (no upper bound). */
  open?: boolean;
}

/**
 * Fixed rate classes for the unemployment map: 5–10% green, 10–15% light yellow, 15–20% yellow, 20–25% red.
 * A rate below 5% counts as green and one of 25% or more as red, so no district is left grey.
 */
export const RATE_CLASSES: readonly RateClass[] = [
  { min: 5, max: 10, color: '#22c55e' },
  { min: 10, max: 15, color: '#fef08a' },
  { min: 15, max: 20, color: '#facc15' },
  { min: 20, max: 25, color: '#dc2626' },
];

/**
 * Fixed classes for the youth NEET map: 15–20% green, 20–25% light yellow, 25–30% yellow, 30% and above red.
 * A rate below 15% counts as green.
 */
export const NEET_CLASSES: readonly RateClass[] = [
  { min: 15, max: 20, color: '#22c55e' },
  { min: 20, max: 25, color: '#fef08a' },
  { min: 25, max: 30, color: '#facc15' },
  { min: 30, max: 35, color: '#dc2626', open: true },
];

/** The fixed class a value falls in (its lower bound included), with the end classes open. */
export function classIndex(classes: readonly RateClass[], v: number): number {
  const i = classes.findIndex((c) => v < c.max);
  return i === -1 ? classes.length - 1 : i;
}

/** Legend rows for fixed classes: "5% – 10%", or an open end when some value falls outside the classes. */
export function fixedClassItems(classes: readonly RateClass[], values: number[]): LegendItem[] {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const last = classes.length - 1;
  return classes.map((c, i) => ({
    color: c.color,
    label: i === 0 && lo < c.min ? `Under ${c.max}%` : i === last && (c.open || hi >= c.max) ? `${c.min}% and above` : `${c.min}% – ${c.max}%`,
  }));
}
