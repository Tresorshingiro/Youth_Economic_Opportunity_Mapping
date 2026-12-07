import type { EChartsCoreOption } from 'echarts/core';
import type { Mode } from '../theme';
import { chartTheme, escapeHtml, tipRow, tipTitle } from './base';

/** One district's value in a ranking, with extra tooltip lines. */
export interface RankRow {
  id: string;
  name: string;
  province: string;
  value: number;
  /** Extra tooltip rows: label and formatted value. */
  extra?: [string, string][];
}

/** One district in mirror bars: a value growing left and one growing right, with extra tooltip lines. */
export interface MirrorRow {
  id: string;
  name: string;
  province: string;
  left: number;
  right: number;
  extra?: [string, string][];
}

const compact = (v: number) => (v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(v));

/**
 * Mirror bars: one row per district, the left value growing left and the right value growing right from the
 * district names in the middle. Each side has its own scale, so a count in thousands sits beside one in tens.
 * Sorted by the left value, highest first; the selected district stays bright and a click picks a district.
 */
export function mirrorOption(
  rows: MirrorRow[], selected: string | null, mode: Mode,
  opts: { left: { name: string; color: string }; right: { name: string; color: string }; footnote?: string },
): EChartsCoreOption {
  const t = chartTheme(mode);
  const sorted = [...rows].sort((a, b) => b.left - a.left || a.name.localeCompare(b.name));
  const names = sorted.map((d) => d.name);
  const fade = (d: MirrorRow) => (selected === null || d.id === selected ? 1 : 0.45);
  const fmtN = (v: number) => v.toLocaleString('en-US');
  // The district names fill the middle 24%; value labels need room at each outer end.
  const top = 30;
  const xAxis = (gridIndex: number, inverse: boolean) => ({
    type: 'value', gridIndex, inverse, ...t.axis, axisLine: { show: false },
    axisLabel: { ...t.axis.axisLabel, formatter: compact, hideOverlap: true },
  });
  const yAxis = (gridIndex: number, showLabels: boolean) => ({
    type: 'category', gridIndex, inverse: true, data: names, position: gridIndex === 0 ? 'right' : 'left',
    ...t.axis, axisLine: { show: false },
    axisLabel: { ...t.axis.axisLabel, show: showLabels, color: t.c.ink2, align: 'left', margin: 8 },
  });
  const series = (side: 'left' | 'right', i: number) => {
    const o = opts[side];
    return {
      type: 'bar', name: o.name, xAxisIndex: i, yAxisIndex: i, barMaxWidth: 12, barCategoryGap: '28%', cursor: 'pointer',
      // The legend's swatch takes the series colour.
      itemStyle: { color: o.color },
      data: sorted.map((d) => ({
        value: d[side],
        itemStyle: { color: o.color, borderRadius: side === 'left' ? [4, 0, 0, 4] : [0, 4, 4, 0], opacity: fade(d) },
      })),
      label: { show: true, position: side, ...t.label, formatter: (p: { value: number }) => fmtN(p.value) },
    };
  };
  return {
    animationDuration: 300,
    legend: { ...t.legend, top: 0, data: [opts.left.name, opts.right.name], selectedMode: false },
    grid: [
      { left: 44, right: '62%', top, bottom: 22 },
      { left: '62%', right: 36, top, bottom: 22 },
    ],
    axisPointer: { link: [{ yAxisIndex: 'all' }] },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const d = sorted[ps[0].dataIndex];
        return tipTitle(d.name) + tipRow(opts.left.color, opts.left.name, fmtN(d.left)) + tipRow(opts.right.color, opts.right.name, fmtN(d.right)) +
          (d.extra ?? []).map(([k, v]) => tipRow(t.c.muted, k, v)).join('') +
          `<div style="color:${t.c.muted};margin-top:4px">${escapeHtml(d.province)}${opts.footnote ? ` · ${escapeHtml(opts.footnote)}` : ''} · click to filter</div>`;
      },
    },
    xAxis: [xAxis(0, true), xAxis(1, false)],
    // The names sit just right of the left grid, in the middle gap.
    yAxis: [yAxis(0, true), yAxis(1, false)],
    series: [series('left', 0), series('right', 1)],
  };
}

/**
 * Districts ranked by one value, highest first; the selected one stays bright and a click picks a district.
 * `show` formats the value on the bar, the axis and the tooltip.
 */
export function rankOption(
  rows: RankRow[], selected: string | null, mode: Mode,
  opts: { name: string; color: string; show: (v: number) => string; axis?: (v: number) => string; footnote?: string },
): EChartsCoreOption {
  const t = chartTheme(mode);
  const sorted = [...rows].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  return {
    animationDuration: 300,
    grid: { left: 4, right: 56, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const d = sorted[ps[0].dataIndex];
        return tipTitle(d.name) + tipRow(opts.color, opts.name, opts.show(d.value)) +
          (d.extra ?? []).map(([k, v]) => tipRow(t.c.muted, k, v)).join('') +
          `<div style="color:${t.c.muted};margin-top:4px">${escapeHtml(d.province)}${opts.footnote ? ` · ${escapeHtml(opts.footnote)}` : ''} · click to filter</div>`;
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: opts.axis ?? opts.show } },
    yAxis: { type: 'category', inverse: true, data: sorted.map((d) => d.name), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: [{
      type: 'bar',
      name: opts.name,
      barMaxWidth: 12,
      barCategoryGap: '28%',
      cursor: 'pointer',
      data: sorted.map((d) => ({
        value: d.value,
        itemStyle: { color: opts.color, borderRadius: [0, 4, 4, 0], opacity: selected === null || d.id === selected ? 1 : 0.45 },
      })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => opts.show(p.value) },
    }],
  };
}
