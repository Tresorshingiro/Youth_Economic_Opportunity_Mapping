import type { EChartsCoreOption } from 'echarts/core';
import type { Feature, Point } from 'geojson';
import { LAYERS, sectorLabel, type SectorId } from '../config/sectors';
import type { EconomySummary } from '../data/economy';
import type { FoodBasketProps } from '../lib/api';
import { compact, fmt, pct } from '../lib/format';
import { SECTOR_COLORS, type Mode } from '../theme';
import { chartTheme, escapeHtml, tipRow, tipTitle } from './base';

const sectorColor = (id: SectorId, mode: Mode) => SECTOR_COLORS[id][mode];
const layerSector = new Map(LAYERS.map((l) => [l.key, l.sector]));

function hbar(mode: Mode, names: string[], values: { value: number; color: string; tip: string }[], opts: { clickable?: boolean } = {}): EChartsCoreOption {
  const t = chartTheme(mode);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 52, top: 4, bottom: 4, containLabel: true },
    tooltip: { ...t.tooltip, trigger: 'axis', axisPointer: t.axisPointer, formatter: (ps: { dataIndex: number }[]) => values[ps[0].dataIndex].tip },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: { type: 'category', inverse: true, data: names, ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, width: 150, overflow: 'truncate' } },
    series: [{
      type: 'bar',
      barMaxWidth: 14,
      barCategoryGap: '30%',
      cursor: opts.clickable ? 'pointer' : 'default',
      data: values.map((v) => ({ value: v.value, itemStyle: { color: v.color, borderRadius: [0, 4, 4, 0] } })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => fmt(p.value) },
    }],
  };
}

export function sectorOption(bySector: EconomySummary['bySector'], mode: Mode): EChartsCoreOption {
  const total = bySector.reduce((s, x) => s + x.count, 0);
  return hbar(
    mode,
    bySector.map((s) => sectorLabel(s.id)),
    bySector.map((s) => ({
      value: s.count,
      color: sectorColor(s.id, mode),
      tip: tipTitle(sectorLabel(s.id)) + tipRow(sectorColor(s.id, mode), 'Mapped', fmt(s.count)) + tipRow(sectorColor(s.id, mode), 'Share', pct(s.count, total)),
    })),
  );
}

export function layerOption(byLayer: EconomySummary['byLayer'], mode: Mode): EChartsCoreOption {
  return hbar(
    mode,
    byLayer.map((l) => l.title),
    byLayer.map((l) => ({
      value: l.count,
      color: sectorColor(l.sector, mode),
      tip: tipTitle(l.title) + tipRow(sectorColor(l.sector, mode), sectorLabel(l.sector), fmt(l.count)),
    })),
  );
}

/** Every district by mapped opportunities, most first, stacked by category. */
export function districtRankingOption(top: EconomySummary['byDistrict'], active: SectorId[], selected: string | null, mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 16, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const d = top[ps[0].dataIndex];
        const rows = active.filter((s) => d.bySector[s] > 0).sort((a, b) => d.bySector[b] - d.bySector[a]);
        return tipTitle(d.name) + rows.map((s) => tipRow(sectorColor(s, mode), sectorLabel(s), fmt(d.bySector[s]))).join('') +
          `<div style="color:${t.c.muted};margin-top:4px">${fmt(d.total)} in total · click to filter</div>`;
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: { type: 'category', inverse: true, data: top.map((d) => d.name), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: active.map((s) => ({
      type: 'bar',
      name: sectorLabel(s),
      stack: 'sector',
      barMaxWidth: 14,
      cursor: 'pointer',
      itemStyle: { color: sectorColor(s, mode) },
      data: top.map((d) => ({ value: d.bySector[s] ?? 0, itemStyle: { opacity: selected === null || d.id === selected ? 1 : 0.4 } })),
    })),
  };
}

/** Food & beverage industries per category, with employees in the tooltip. */
export function industryOption(rows: { category: unknown; employee: unknown }[], mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  const byCat = new Map<string, { n: number; employees: number }>();
  for (const r of rows) {
    const cat = String(r.category ?? '').trim() || 'Uncategorised';
    const e = byCat.get(cat) ?? { n: 0, employees: 0 };
    e.n += 1;
    e.employees += Number(r.employee) || 0;
    byCat.set(cat, e);
  }
  const sorted = [...byCat].sort((a, b) => b[1].n - a[1].n);
  const color = sectorColor('industry', mode);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 52, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const [cat, v] = sorted[ps[0].dataIndex];
        return tipTitle(cat) + tipRow(color, 'Industries', fmt(v.n)) + tipRow(color, 'Employees reported', fmt(v.employees));
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false } },
    yAxis: { type: 'category', inverse: true, data: sorted.map(([c]) => c), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: [{
      type: 'bar',
      barMaxWidth: 14,
      data: sorted.map(([, v]) => ({ value: v.n, employees: v.employees })),
      itemStyle: { color, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', ...t.label },
    }],
  };
}

/**
 * How many of the 30 districts each layer covers. When a district is selected
 * and a layer has nothing there, the bar says so in words, so an unsurveyed
 * district is not read as one without opportunities.
 */
export function coverageOption(coverage: EconomySummary['coverage'], selectedName: string | null, mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  const rows = [...coverage].sort((a, b) => b.districtsWithData - a.districtsWithData);
  const missing = (r: (typeof rows)[number]) => selectedName !== null && r.hasDataInSelected === false;
  return {
    animationDuration: 300,
    grid: { left: 4, right: 12, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const r = rows[ps[0].dataIndex];
        const col = sectorColor(layerSector.get(r.key) ?? 'trade', mode);
        return tipTitle(r.title) + tipRow(col, 'Districts with records', `${r.districtsWithData} of ${r.of}`) +
          (missing(r) ? `<div style="color:${t.c.muted};margin-top:4px">No records mapped in ${escapeHtml(selectedName!)}</div>` : '');
      },
    },
    xAxis: { type: 'value', max: rows[0]?.of ?? 30, ...t.axis, axisLine: { show: false } },
    yAxis: { type: 'category', inverse: true, data: rows.map((r) => r.title), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, width: 150, overflow: 'truncate' } },
    series: [{
      type: 'bar',
      barMaxWidth: 12,
      data: rows.map((r) => ({
        value: r.districtsWithData,
        itemStyle: {
          color: sectorColor(layerSector.get(r.key) ?? 'trade', mode),
          opacity: missing(r) ? 0.35 : 1,
          borderRadius: [0, 4, 4, 0],
        },
        label: {
          show: true,
          position: 'insideLeft',
          formatter: missing(r) ? `No records mapped in ${selectedName}` : `${r.districtsWithData}/${r.of}`,
          color: missing(r) ? t.c.ink2 : '#ffffff',
          fontSize: 10,
          fontWeight: 600,
        },
      })),
    }],
  };
}

/** Food basket sites per district, with total hectares in the tooltip (spec §7a). */
export function foodBasketByDistrictOption(
  sites: Feature<Point, FoodBasketProps>[],
  names: Map<string, string>,
  selected: string | null,
  mode: Mode,
): EChartsCoreOption {
  const t = chartTheme(mode);
  const color = sectorColor('agriculture', mode);
  const by = new Map<string, { n: number; ha: number }>();
  for (const s of sites) {
    const id = s.properties.district_id;
    if (!id) continue;
    const e = by.get(id) ?? { n: 0, ha: 0 };
    e.n += 1;
    e.ha += Number(s.properties.area_ha) || 0;
    by.set(id, e);
  }
  const rows = [...by].sort((a, b) => b[1].n - a[1].n);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 48, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const [id, v] = rows[ps[0].dataIndex];
        return tipTitle(names.get(id) ?? id) + tipRow(color, 'Food basket sites', fmt(v.n)) + tipRow(color, 'Hectares', fmt(v.ha)) +
          `<div style="color:${t.c.muted};margin-top:4px">Click to filter</div>`;
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: { type: 'category', inverse: true, data: rows.map(([id]) => names.get(id) ?? id), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: [{
      type: 'bar',
      barMaxWidth: 12,
      cursor: 'pointer',
      data: rows.map(([id, v]) => ({ value: v.n, hectares: v.ha, itemStyle: { opacity: selected === null || id === selected ? 1 : 0.4 } })),
      itemStyle: { color, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => compact(p.value) },
    }],
  };
}

const SEASON_COLORS ={ light: ['#16a34a', '#86efac', '#14532d'], dark: ['#4ade80', '#bbf7d0', '#15803d'] } as const;

/** Top 8 crops in the food basket sites, counted per season. */
export function cropsOption(sites: Feature<Point, FoodBasketProps>[], selected: string | null, mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  const scoped = selected ? sites.filter((s) => s.properties.district_id === selected) : sites;
  const seasons = ['crops_a', 'crops_b', 'crops_c'] as const;
  const counts = new Map<string, [number, number, number]>();
  for (const s of scoped) {
    seasons.forEach((k, i) => {
      for (const crop of s.properties[k] ?? []) {
        const c = counts.get(crop) ?? [0, 0, 0];
        c[i] += 1;
        counts.set(crop, c);
      }
    });
  }
  const top = [...counts].sort((a, b) => b[1][0] + b[1][1] + b[1][2] - (a[1][0] + a[1][1] + a[1][2])).slice(0, 8);
  const labels = ['Season A', 'Season B', 'Season C'];
  return {
    animationDuration: 300,
    grid: { left: 4, right: 12, top: 30, bottom: 4, containLabel: true },
    legend: { ...t.legend, top: 0, left: 0 },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const [crop, c] = top[ps[0].dataIndex];
        return tipTitle(crop) + labels.map((l, i) => tipRow(SEASON_COLORS[mode][i], l, `${fmt(c[i])} sites`)).join('');
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: { type: 'category', inverse: true, data: top.map(([c]) => c), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: labels.map((l, i) => ({
      type: 'bar',
      name: l,
      stack: 'season',
      barMaxWidth: 14,
      itemStyle: { color: SEASON_COLORS[mode][i], borderRadius: i === 2 ? [0, 4, 4, 0] : 0 },
      data: top.map(([, c]) => c[i]),
    })),
  };
}
