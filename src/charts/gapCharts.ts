import type { EChartsCoreOption } from 'echarts/core';
import type { SectorId } from '../config/sectors';
import { sectorLabel } from '../config/sectors';
import type { DistrictRate, GapMatrix } from '../data/gaps';
import { fmtDensity } from '../data/density';
import { compact, fmt } from '../lib/format';
import type { Mode } from '../theme';
import { chartTheme, escapeHtml, tipRow, tipTitle } from './base';

/** Below Rwanda's rate: one warm tone everywhere, always with a label beside it. */
export const GAP_COLOR = { light: '#d97706', dark: '#fbbf24' } as const;

/** Short category names for the heatmap's columns. */
export const SHORT: Record<SectorId, string> = {
  trade: 'Trade', industry: 'Industry', mining: 'Mining', agriculture: 'Agriculture', finance: 'Finance',
  tourism: 'Tourism', health: 'Health', education: 'Skills', transport: 'Transport', partners: 'Partners',
};

const ratioText = (r: number | null) => (r === null ? '—' : `${r < 10 ? r.toFixed(1) : Math.round(r)}× Rwanda`);

/**
 * Districts by sites per 10,000 youth, best first, with Rwanda's rate as a dashed line; districts below it
 * in the gap colour.
 */
export function gapRankOption(rows: DistrictRate[], national: number | null, selected: string | null, mode: Mode, color: string): EChartsCoreOption {
  const t = chartTheme(mode);
  const shown = rows.filter((r) => r.rate !== null);
  const gap = GAP_COLOR[mode];
  return {
    animationDuration: 300,
    grid: { left: 4, right: 56, top: national !== null ? 22 : 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const r = shown[ps[0].dataIndex];
        return tipTitle(r.name) + tipRow(color, 'Per 10,000 youth', fmtDensity(r.rate!)) + tipRow(t.c.muted, 'Sites', fmt(r.count)) +
          tipRow(t.c.muted, 'Youth (16–30)', fmt(r.youth)) + tipRow((r.ratio ?? 1) < 1 ? gap : color, 'Compared with Rwanda', ratioText(r.ratio)) +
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
        itemStyle: { color: r.ratio !== null && r.ratio < 1 ? gap : color, borderRadius: [0, 4, 4, 0], opacity: selected === null || r.id === selected ? 1 : 0.4 },
      })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => fmtDensity(p.value) },
      markLine: national !== null
        ? { silent: true, symbol: 'none', lineStyle: { type: 'dashed', color: t.c.ink2, width: 1 }, label: { formatter: `Rwanda ${fmtDensity(national)}`, color: t.c.ink2, fontSize: 10, position: 'end' }, data: [{ xAxis: national }] }
        : undefined,
    }],
  };
}

/**
 * Every district against every category: the cell is the district's rate as a multiple of Rwanda's for
 * that category (capped at 2). Cell names are "<district id>|<category>", so a click can open the tab.
 */
export function heatmapOption(m: GapMatrix, mode: Mode, selected: string | null): EChartsCoreOption {
  const t = chartTheme(mode);
  const dark = mode === 'dark';
  const data = m.rows.flatMap((r, y) => r.cells.flatMap((c, x) => (c.ratio === null ? [] : [{
    name: `${r.id}|${c.cat}`,
    value: [x, y, Math.min(2, Math.round(c.ratio * 100) / 100)] as [number, number, number],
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
        const nat = m.national[cat];
        return tipTitle(`${r.name} · ${sectorLabel(cat)}`) + tipRow(t.c.muted, 'Sites', fmt(c.count)) +
          tipRow(t.c.muted, 'Per 10,000 youth', c.rate === null ? '—' : fmtDensity(c.rate)) +
          tipRow(t.c.muted, 'Rwanda', nat == null ? '—' : fmtDensity(nat)) +
          tipRow((c.ratio ?? 1) < 1 ? GAP_COLOR[mode] : t.c.accent, 'Compared with Rwanda', ratioText(c.ratio)) +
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
        { lte: 0, label: 'None mapped', color: dark ? '#334155' : '#e2e8f0' },
        { gt: 0, lt: 0.5, label: 'Under half of Rwanda', color: dark ? '#b45309' : '#d97706' },
        { gte: 0.5, lt: 1, label: 'Below Rwanda', color: dark ? '#78350f' : '#fcd34d' },
        { gte: 1, lt: 1.5, label: 'Around Rwanda', color: dark ? '#3730a3' : '#c7d2fe' },
        { gte: 1.5, label: '1.5× Rwanda or more', color: dark ? '#6366f1' : '#4f46e5' },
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
