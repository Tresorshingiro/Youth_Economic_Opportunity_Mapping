import type { EChartsCoreOption } from 'echarts/core';
import type { SectorId } from '../config/sectors';
import { sectorLabel } from '../config/sectors';
import type { DistrictRate, GapMatrix } from '../data/gaps';
import { fmtDensity } from '../data/density';
import { compact, fmt } from '../lib/format';
import type { Mode } from '../theme';
import { chartTheme, escapeHtml, tipRow, tipTitle } from './base';

/** A warning tone for layers collected in only a few districts, always with a label beside it. */
export const GAP_COLOR = { light: '#d97706', dark: '#fbbf24' } as const;

/** Short category names for the heatmap's columns. */
export const SHORT: Record<SectorId, string> = {
  trade: 'Trade', industry: 'Industry', mining: 'Mining', agriculture: 'Agriculture', finance: 'Finance',
  tourism: 'Tourism', health: 'Health', education: 'Skills', transport: 'Transport', partners: 'Partners',
};

/** 1st, 2nd, 3rd, 4th, 11th, 21st … */
const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
};

/** Districts by sites per 10,000 youth, most first, in the category's colour. */
export function gapRankOption(rows: DistrictRate[], selected: string | null, mode: Mode, color: string): EChartsCoreOption {
  const t = chartTheme(mode);
  const shown = rows.filter((r) => r.rate !== null);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 56, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const r = shown[ps[0].dataIndex];
        return tipTitle(r.name) + tipRow(color, 'Per 10,000 youth', fmtDensity(r.rate!)) + tipRow(t.c.muted, 'Sites', fmt(r.count)) +
          tipRow(t.c.muted, 'Youth (16–30)', fmt(r.youth)) +
          `<div style="color:${t.c.muted};margin-top:4px">${escapeHtml(r.province)} · click to pick</div>`;
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => fmtDensity(v) } },
    yAxis: { type: 'category', inverse: true, data: shown.map((r) => r.name), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: [{
      type: 'bar',
      name: 'Per 10,000 youth',
      barMaxWidth: 12,
      barCategoryGap: '28%',
      cursor: 'pointer',
      data: shown.map((r) => ({
        value: r.rate!,
        itemStyle: { color, borderRadius: [0, 4, 4, 0], opacity: selected === null || r.id === selected ? 1 : 0.4 },
      })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => fmtDensity(p.value) },
    }],
  };
}

/**
 * Every district against every category: each cell is shaded by the district's rate per 10,000 youth as a share
 * of the highest district rate in that category, so every column uses its own scale. Cell names are
 * "<district id>|<category>", so a click can open the tab.
 */
export function heatmapOption(m: GapMatrix, mode: Mode, selected: string | null): EChartsCoreOption {
  const t = chartTheme(mode);
  const dark = mode === 'dark';
  const data = m.rows.flatMap((r, y) => r.cells.flatMap((c, x) => (c.share === null ? [] : [{
    name: `${r.id}|${c.cat}`,
    value: [x, y, Math.round(c.share * 100) / 100] as [number, number, number],
    itemStyle: selected && r.id === selected ? { borderColor: t.c.ink, borderWidth: 2 } : undefined,
  }])));
  return {
    animationDuration: 300,
    grid: { left: 4, right: 8, top: 8, bottom: 64, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'item',
      formatter: (p: { name: string }) => {
        const [id, cat] = p.name.split('|') as [string, SectorId];
        const r = m.rows.find((x) => x.id === id);
        const c = r?.cells.find((x) => x.cat === cat);
        if (!r || !c) return '';
        return tipTitle(`${r.name} · ${sectorLabel(cat)}`) + tipRow(t.c.muted, 'Sites', fmt(c.count)) +
          tipRow(t.c.accent, 'Per 10,000 youth', c.rate === null ? '—' : fmtDensity(c.rate)) +
          (c.rank !== null && c.count > 0 ? tipRow(t.c.muted, 'Place among these districts', `${ordinal(c.rank)} of ${m.rated[cat] ?? '—'}`) : '') +
          `<div style="color:${t.c.muted};margin-top:4px">Click to open ${escapeHtml(sectorLabel(cat))} for ${escapeHtml(r.name)}</div>`;
      },
    },
    xAxis: { type: 'category', data: m.cats.map((c) => SHORT[c]), position: 'top', ...t.axis, splitLine: { show: false }, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, interval: 0 } },
    yAxis: { type: 'category', inverse: true, data: m.rows.map((r) => r.name), ...t.axis, splitLine: { show: false }, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, interval: 0 } },
    visualMap: {
      type: 'piecewise',
      dimension: 2,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemWidth: 12,
      itemHeight: 12,
      textStyle: { color: t.c.ink2, fontSize: 11 },
      pieces: [
        // Shares of the column's highest rate: one hue, more is darker (brighter in dark mode).
        { lte: 0, label: 'None mapped', color: dark ? '#334155' : '#e2e8f0' },
        { gt: 0, lt: 0.25, label: 'Fewest', color: dark ? '#312e81' : '#e0e7ff' },
        { gte: 0.25, lt: 0.5, label: 'Fewer', color: dark ? '#4338ca' : '#a5b4fc' },
        { gte: 0.5, lt: 0.75, label: 'More', color: dark ? '#6366f1' : '#6366f1' },
        { gte: 0.75, label: 'Most', color: dark ? '#a5b4fc' : '#3730a3' },
      ],
    },
    series: [{
      type: 'heatmap',
      cursor: 'pointer',
      data,
      itemStyle: { borderColor: t.c.card, borderWidth: 2, borderRadius: 3 },
      emphasis: { itemStyle: { borderColor: t.c.ink, borderWidth: 1 } },
    }],
  };
}

/** The district and category of a clicked heatmap cell ("<district id>|<category>"). */
export function cellTarget(name: string): { district: string; cat: SectorId } | null {
  const [district, cat] = name.split('|');
  if (!/^\d{2}$/.test(district ?? '') || !(cat in SHORT)) return null;
  return { district, cat: cat as SectorId };
}

/** One breakdown of a category's records (minerals, trade centre types…), the twelve largest values. */
export function breakdownOption(rows: { value: string; count: number }[], mode: Mode, color: string): EChartsCoreOption {
  const t = chartTheme(mode);
  const top = rows.slice(0, 12);
  const total = rows.reduce((a, r) => a + r.count, 0);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 48, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const r = top[ps[0].dataIndex];
        return tipTitle(r.value) + tipRow(color, 'Sites', fmt(r.count)) + tipRow(t.c.muted, 'Share', total ? `${Math.round((r.count / total) * 100)}%` : '—');
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: { type: 'category', inverse: true, data: top.map((r) => r.value), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, width: 150, overflow: 'truncate' } },
    series: [{
      type: 'bar',
      barMaxWidth: 12,
      data: top.map((r) => ({ value: r.count, itemStyle: { color, borderRadius: [0, 4, 4, 0] } })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => compact(p.value) },
    }],
  };
}
