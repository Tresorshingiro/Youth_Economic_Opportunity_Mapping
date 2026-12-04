import type { EChartsCoreOption } from 'echarts/core';
import type { Feature, Point } from 'geojson';
import { LAYERS, sectorLabel, type SectorId } from '../config/sectors';
import type { EconomySummary } from '../data/economy';
import type { FoodBasketProps } from '../lib/api';
import { siteHa, type DistrictHectares } from '../data/foodBasket';
import { equalIntervals, spreadRamp } from '../data/youth';
import { compact, fmt, pct } from '../lib/format';
import { SECTOR_COLORS, type Mode } from '../theme';
import { FONT, chartTheme, escapeHtml, tipRow, tipTitle } from './base';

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

/** Mapped sites per category; with `clickable`, a bar opens its category's tab. */
export function sectorOption(bySector: EconomySummary['bySector'], mode: Mode, clickable = false): EChartsCoreOption {
  const total = bySector.reduce((s, x) => s + x.count, 0);
  const t = chartTheme(mode);
  return hbar(
    mode,
    bySector.map((s) => sectorLabel(s.id)),
    bySector.map((s) => ({
      value: s.count,
      color: sectorColor(s.id, mode),
      tip: tipTitle(sectorLabel(s.id)) + tipRow(sectorColor(s.id, mode), 'Mapped', fmt(s.count)) + tipRow(sectorColor(s.id, mode), 'Share', pct(s.count, total)) +
        (clickable ? `<div style="color:${t.c.muted};margin-top:4px">Click to open ${escapeHtml(sectorLabel(s.id))}</div>` : ''),
    })),
    { clickable },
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
    grid: { left: 4, right: 48, top: 4, bottom: 4, containLabel: true },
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
    } as Record<string, unknown>)).concat([{
      // An empty bar at the end of each stack, carrying the district's total as its label.
      type: 'bar',
      name: 'Total',
      stack: 'sector',
      silent: true,
      barMaxWidth: 14,
      data: top.map(() => 0),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { dataIndex: number }) => fmt(active.reduce((a, s) => a + (top[p.dataIndex]?.bySector[s] ?? 0), 0)) },
    }]),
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

/** Hectares with one decimal under 10 ha, whole numbers above: "4.5 ha", "1,250 ha". */
export const fmtHa = (ha: number) => `${ha > 0 && ha < 10 ? ha.toFixed(1) : fmt(ha)} ha`;

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Sequential greens for hectares, least first; light mode darkens with more, dark mode brightens. The lightest
 * step still stands out from the treemap's grey province frame.
 */
const HA_RAMP = {
  light: ['#bbf7d0', '#86efac', '#4ade80', '#15803d', '#14532d'],
  dark: ['#14532d', '#166534', '#15803d', '#22c55e', '#86efac'],
} as const;
/** Per mode, the steps that need the contrasting text colour (white on dark greens, near-black on bright ones). */
const HA_STRONG = {
  light: new Set<string>(['#15803d', '#14532d']),
  dark: new Set<string>(['#22c55e', '#86efac']),
} as const;

/** Up to five equal-interval hectare classes over the positive values, each with its colour and text colour. */
function haClasses(values: number[], mode: Mode) {
  const edges = equalIntervals(values.filter((v) => v > 0), 5);
  const ramp = spreadRamp(HA_RAMP[mode], edges.length - 1);
  const t = chartTheme(mode);
  const classes = ramp.map((color, i) => ({
    min: edges[i],
    max: edges[i + 1],
    color,
    text: HA_STRONG[mode].has(color) ? (mode === 'dark' ? '#052e16' : '#ffffff') : t.c.ink,
  }));
  /** The class of a positive value (values past the top edge go in the top class). */
  const classOf = (v: number) => classes.find((c) => v <= c.max) ?? classes[classes.length - 1];
  return { classes, classOf };
}

/**
 * Food basket hectares per district as a treemap: provinces hold their districts, each box sized by its
 * hectares and shaded by them too. Districts with no area recorded cannot have a box; the page lists them.
 * A click on a district reports its name.
 */
export function foodBasketTreemapOption(rows: DistrictHectares[], selected: string | null, mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  const { classOf } = haClasses(rows.map((r) => r.ha), mode);
  const frame = mode === 'dark' ? '#1f2937' : '#e2e8f0';
  const byId = new Map(rows.map((r) => [r.id, r]));
  const provinces = new Map<string, DistrictHectares[]>();
  for (const r of rows) if (r.ha > 0) provinces.set(r.province, [...(provinces.get(r.province) ?? []), r]);
  const total = (ds: DistrictHectares[]) => ds.reduce((a, d) => a + d.ha, 0);
  const data = [...provinces]
    .sort((a, b) => total(b[1]) - total(a[1]))
    // No value of its own: the treemap sums the districts, so the province box holds them exactly.
    .map(([name, ds]) => ({
      name,
      itemStyle: { color: frame, borderColor: frame },
      children: ds.map((d) => {
        const c = classOf(d.ha);
        const picked = d.id === selected;
        return {
          name: d.name,
          id: d.id,
          value: round1(d.ha),
          itemStyle: {
            color: c.color,
            opacity: selected === null || picked ? 1 : 0.45,
            ...(picked ? { borderColor: t.c.ink, borderWidth: 2 } : {}),
          },
          label: { color: c.text },
        };
      }),
    }));
  return {
    animationDuration: 300,
    tooltip: {
      ...t.tooltip,
      trigger: 'item',
      formatter: (p: { name: string; value: number; data?: { id?: string } }) => {
        const d = p.data?.id ? byId.get(p.data.id) : undefined;
        if (!d) {
          const ds = provinces.get(p.name) ?? [];
          return tipTitle(p.name) + tipRow(t.c.muted, 'Food basket area', fmtHa(p.value)) + tipRow(t.c.muted, 'Districts', fmt(ds.length));
        }
        const unmeasured = d.sites - d.measured;
        return tipTitle(d.name) + tipRow(classOf(d.ha).color, 'Food basket area', fmtHa(d.ha)) + tipRow(t.c.muted, 'Sites', fmt(d.sites)) +
          (d.measured ? tipRow(t.c.muted, 'Average site', fmtHa(d.ha / d.measured)) : '') +
          `<div style="color:${t.c.muted};margin-top:4px">${escapeHtml(d.province)}${unmeasured ? ` · ${fmt(unmeasured)} sites with no area recorded` : ''} · click to filter</div>`;
      },
    },
    series: [{
      type: 'treemap',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      roam: false,
      nodeClick: false,
      breadcrumb: { show: false },
      // No `cursor` here: ECharts 5 then sets it on every box's content, and a box too small to have content (on
      // phone-width cards) throws, which stops the treemap drawing.
      data,
      label: {
        show: true,
        overflow: 'truncate',
        fontFamily: FONT,
        formatter: (p: { name: string; value: number }) => `{n|${p.name}}\n{v|${compact(p.value)} ha}`,
        rich: { n: { fontSize: 12, fontWeight: 600, lineHeight: 16 }, v: { fontSize: 11, lineHeight: 15 } },
      },
      levels: [
        { itemStyle: { borderWidth: 0, gapWidth: 4 } },
        {
          itemStyle: { borderWidth: 3, gapWidth: 2 },
          // Its own plain formatter: the district labels' rich-text markup would otherwise show as text here.
          upperLabel: {
            show: true,
            height: 22,
            color: t.c.ink,
            fontFamily: FONT,
            fontSize: 11,
            fontWeight: 600,
            overflow: 'truncate',
            formatter: (p: { name: string; value: number }) => `${p.name}  ·  ${compact(p.value)} ha`,
          },
        },
        { itemStyle: { borderWidth: 0, gapWidth: 2, borderRadius: 3 } },
      ],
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

/**
 * Top 8 crops by the hectares of the food basket sites growing them, as a crop × season heatmap: each cell
 * shaded and labelled with its hectares. The survey gives one area per site, not per crop, so a site growing
 * several crops counts its whole area under each (the tooltip says so).
 */
export function cropHectaresOption(sites: Feature<Point, FoodBasketProps>[], mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  const seasons = ['crops_a', 'crops_b', 'crops_c'] as const;
  const by = new Map<string, { ha: [number, number, number]; n: [number, number, number] }>();
  for (const s of sites) {
    const ha = siteHa(s);
    seasons.forEach((k, i) => {
      for (const crop of new Set(s.properties[k] ?? [])) {
        const e = by.get(crop) ?? { ha: [0, 0, 0], n: [0, 0, 0] };
        e.ha[i] += ha;
        e.n[i] += 1;
        by.set(crop, e);
      }
    });
  }
  const sum = (v: [number, number, number]) => v[0] + v[1] + v[2];
  const top = [...by].filter(([, e]) => sum(e.ha) > 0).sort((a, b) => sum(b[1].ha) - sum(a[1].ha) || a[0].localeCompare(b[0])).slice(0, 8);
  const labels = ['Season A', 'Season B', 'Season C'];
  const { classes, classOf } = haClasses(top.flatMap(([, e]) => e.ha), mode);
  const none = mode === 'dark' ? '#1f2937' : '#f1f5f9';
  const data = top.flatMap(([crop, e], y) => e.ha.map((ha, x) => ({
    name: `${crop}|${x}`,
    value: [x, y, round1(ha)] as [number, number, number],
    label: { color: ha > 0 ? classOf(ha).text : t.c.muted },
  })));
  return {
    animationDuration: 300,
    grid: { left: 4, right: 8, top: 4, bottom: 40, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'item',
      formatter: (p: { name: string }) => {
        const [crop, x] = p.name.split('|');
        const e = by.get(crop);
        const i = Number(x);
        if (!e) return '';
        return tipTitle(`${crop} · ${labels[i]}`) + tipRow(e.ha[i] > 0 ? classOf(e.ha[i]).color : none, 'Area of sites growing it', fmtHa(e.ha[i])) +
          tipRow(t.c.muted, 'Sites', fmt(e.n[i])) + tipRow(t.c.muted, 'All seasons', fmtHa(sum(e.ha))) +
          `<div style="color:${t.c.muted};margin-top:4px;max-width:230px;white-space:normal">A site growing several crops counts its whole area under each.</div>`;
      },
    },
    xAxis: { type: 'category', data: labels, position: 'top', ...t.axis, axisLine: { show: false }, splitLine: { show: false }, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, fontWeight: 600 } },
    yAxis: { type: 'category', inverse: true, data: top.map(([c]) => c), ...t.axis, axisLine: { show: false }, splitLine: { show: false }, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, interval: 0 } },
    visualMap: {
      type: 'piecewise',
      dimension: 2,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      itemWidth: 12,
      itemHeight: 12,
      itemGap: 8,
      textStyle: { color: t.c.ink2, fontSize: 11 },
      pieces: [
        { lte: 0, label: 'None', color: none },
        ...classes.map((c, i) => ({ gt: i === 0 ? 0 : c.min, lte: c.max, color: c.color, label: `${compact(c.min)}–${compact(c.max)} ha` })),
      ],
    },
    series: [{
      type: 'heatmap',
      data,
      label: { show: true, fontFamily: FONT, fontSize: 11, fontWeight: 600, formatter: (p: { value: [number, number, number] }) => (p.value[2] > 0 ? compact(p.value[2]) : '–') },
      itemStyle: { borderColor: t.c.card, borderWidth: 3, borderRadius: 6 },
      emphasis: { itemStyle: { borderColor: t.c.ink, borderWidth: 1 } },
    }],
  };
}
