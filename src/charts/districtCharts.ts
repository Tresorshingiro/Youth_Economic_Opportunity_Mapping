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
