import type { EChartsCoreOption } from 'echarts/core';
import type { Economy, Education, Labour, Neet, Ict } from '../data/stats';
import { compact, fmt } from '../lib/format';
import type { Mode } from '../theme';
import { chartTheme, tipRow, tipTitle } from './base';
import { SEX_COLORS } from './youthCharts';

/** Two survey rounds: the older one in a soft tint, the newer in full cobalt. */
const ROUND_COLORS = { light: ['#93b4fd', '#2563eb'], dark: ['#1e40af', '#60a5fa'] } as const;

interface Series {
  name: string;
  color: string;
  values: number[];
}

/**
 * Grouped bars over a few categories. Horizontal when labels are long. `dim`
 * marks categories to fade (a province other than the one chosen).
 */
function groupedBars(mode: Mode, categories: string[], series: Series[], opts: { unit: '%' | 'count'; horizontal?: boolean; dim?: (i: number) => boolean; legend?: boolean }): EChartsCoreOption {
  const t = chartTheme(mode);
  const show = (v: number) => (opts.unit === '%' ? `${v.toFixed(1)}%` : compact(v));
  const cat = { type: 'category', data: categories, ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } };
  const val = {
    type: 'value',
    ...t.axis,
    axisLine: { show: false },
    max: opts.unit === '%' ? (v: { max: number }) => Math.min(100, Math.ceil((v.max * 1.15) / 10) * 10) : undefined,
    axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => (opts.unit === '%' ? `${v}%` : compact(v)) },
  };
  const legend = opts.legend ?? series.length > 1;
  return {
    animationDuration: 300,
    grid: { left: 4, right: opts.horizontal ? 44 : 8, top: legend ? 30 : 8, bottom: 4, containLabel: true },
    legend: legend ? { ...t.legend, top: 0, left: 0 } : undefined,
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const i = ps[0].dataIndex;
        return tipTitle(categories[i]) + series.map((s) => tipRow(s.color, s.name, opts.unit === '%' ? `${s.values[i].toFixed(1)}%` : fmt(s.values[i]))).join('');
      },
    },
    xAxis: opts.horizontal ? val : cat,
    yAxis: opts.horizontal ? { ...cat, inverse: true } : val,
    series: series.map((s) => ({
      type: 'bar',
      name: s.name,
      barMaxWidth: opts.horizontal ? 12 : 22,
      barGap: '18%',
      itemStyle: { color: s.color },
      data: s.values.map((v, i) => ({
        value: v,
        itemStyle: { color: s.color, borderRadius: opts.horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0], opacity: opts.dim?.(i) ? 0.35 : 1 },
      })),
      label: { show: series.length <= 2, position: opts.horizontal ? 'right' : 'top', ...t.label, formatter: (p: { value: number }) => show(p.value) },
    })),
  };
}

export function labourOption(rounds: Labour['rounds'], mode: Mode): EChartsCoreOption {
  const cats = ['Employed', 'Unemployed', 'Outside labour force'];
  return groupedBars(
    mode,
    cats,
    rounds.slice(-2).map((r, i, all) => ({
      name: r.period,
      color: ROUND_COLORS[mode][all.length === 1 ? 1 : i],
      values: [r.employed, r.unemployed, r.outside],
    })),
    { unit: 'count' },
  );
}

export function neetEducationOption(rows: Neet['byEducation'], mode: Mode): EChartsCoreOption {
  return groupedBars(mode, rows.map((r) => r.level), [{ name: 'Share of NEET youth', color: chartTheme(mode).c.accent, values: rows.map((r) => r.pct) }], { unit: '%', horizontal: true });
}

/** A per-province indicator at two survey rounds; other provinces fade when one is chosen. */
export function provinceCompareOption(
  rows: { province: string; now: number; before: number | null }[],
  beforeLabel: string | null,
  nowLabel: string,
  highlight: string | null,
  mode: Mode,
): EChartsCoreOption {
  const sorted = rows;
  const c = ROUND_COLORS[mode];
  const series: Series[] = [];
  if (beforeLabel && sorted.some((r) => r.before !== null)) series.push({ name: beforeLabel, color: c[0], values: sorted.map((r) => r.before ?? 0) });
  series.push({ name: nowLabel, color: c[1], values: sorted.map((r) => r.now) });
  return groupedBars(mode, sorted.map((r) => r.province), series, { unit: '%', horizontal: true, dim: highlight ? (i) => sorted[i].province !== highlight : undefined });
}

export function internetOption(rows: Ict['internet'], mode: Mode): EChartsCoreOption {
  return groupedBars(mode, rows.map((r) => r.area), [{ name: 'Youth using the internet', color: chartTheme(mode).c.accent, values: rows.map((r) => r.pct) }], { unit: '%' });
}

export function schoolRatesOption(rows: Education['rates'], mode: Mode): EChartsCoreOption {
  const dark = mode === 'dark';
  return groupedBars(
    mode,
    rows.map((r) => r.level),
    [
      { name: 'Promotion', color: dark ? '#4ade80' : '#16a34a', values: rows.map((r) => r.promotion) },
      { name: 'Repetition', color: dark ? '#fbbf24' : '#f59e0b', values: rows.map((r) => r.repetition) },
      { name: 'Dropout', color: dark ? '#fb7185' : '#e11d48', values: rows.map((r) => r.dropout) },
    ],
    { unit: '%' },
  );
}

/** Where working youth are employed: all, then by sex. */
export function activityOption(rows: Economy['activities'], mode: Mode): EChartsCoreOption {
  const sex = SEX_COLORS[mode];
  return groupedBars(
    mode,
    rows.map((r) => r.activity),
    [
      { name: 'All working youth', color: chartTheme(mode).c.muted, values: rows.map((r) => r.share) },
      { name: 'Male', color: sex.male, values: rows.map((r) => r.male) },
      { name: 'Female', color: sex.female, values: rows.map((r) => r.female) },
    ],
    { unit: '%' },
  );
}

export function employersOption(rows: Economy['employers'], mode: Mode): EChartsCoreOption {
  return groupedBars(mode, rows.map((r) => r.sector), [{ name: 'Share of working youth', color: chartTheme(mode).c.accent, values: rows.map((r) => r.pct) }], { unit: '%', horizontal: true });
}
