import type { EChartsCoreOption } from 'echarts/core';
import type { Economy, Education, Ict, Labour, Neet, NeetGroup, Population } from '../data/stats';
import { neetBySex } from '../data/stats';
import { FISCAL_MONTHS, THEMES, type CentreSummary, type ThemeId } from '../data/youthCenters';
import { compact, fmt, pct } from '../lib/format';
import type { Mode } from '../theme';
import { chartTheme, escapeHtml, tipRow, tipTitle } from './base';
import { SEX_COLORS, donut } from './youthCharts';

/** Two survey rounds: the older one in a soft tint, the newer in full cobalt. */
export const ROUND_COLORS = { light: ['#93b4fd', '#2563eb'], dark: ['#1e40af', '#60a5fa'] } as const;

/** Broad branches of work, the same on every chart. */
export const BRANCH_COLORS: Record<Mode, Record<string, string>> = {
  light: { Agriculture: '#16a34a', Industry: '#7c3aed', Services: '#2563eb' },
  dark: { Agriculture: '#4ade80', Industry: '#a78bfa', Services: '#60a5fa' },
};

/** Labour force status. */
const STATUS_COLORS: Record<Mode, Record<string, string>> = {
  light: { Employed: '#2563eb', Unemployed: '#f59e0b', 'Outside labour force': '#94a3b8' },
  dark: { Employed: '#60a5fa', Unemployed: '#fbbf24', 'Outside labour force': '#64748b' },
};

/** Youth centre programme themes, in THEMES' order. */
export const THEME_COLORS: Record<Mode, Record<ThemeId, string>> = {
  light: { visits: '#2563eb', culture: '#f59e0b', learning: '#7c3aed', skills: '#16a34a', health: '#e11d48', other: '#64748b' },
  dark: { visits: '#60a5fa', culture: '#fbbf24', learning: '#a78bfa', skills: '#4ade80', health: '#fb7185', other: '#94a3b8' },
};

const URBAN_RURAL: Record<Mode, { urban: string; rural: string }> = {
  light: { urban: '#0891b2', rural: '#a3a3a3' },
  dark: { urban: '#22d3ee', rural: '#737373' },
};

interface Series {
  name: string;
  color: string;
  values: number[];
}

const p1 = (v: number) => `${v.toFixed(1)}%`;

/**
 * Grouped (or stacked) bars over a few categories; horizontal when labels are long. `dim` fades categories
 * (a province other than the one chosen).
 */
function bars(mode: Mode, categories: string[], series: Series[], opts: {
  unit: '%' | 'count'; horizontal?: boolean; stack?: boolean; dim?: (i: number) => boolean; labels?: boolean; max100?: boolean; tipExtra?: (i: number) => string;
  /** Widest a bar may be, in pixels: wide enough for the figures written inside a stack. */
  barMaxWidth?: number;
}): EChartsCoreOption {
  const t = chartTheme(mode);
  const show = (v: number) => (opts.unit === '%' ? p1(v) : compact(v));
  const cat = { type: 'category', data: categories, ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } };
  const val = {
    type: 'value',
    ...t.axis,
    axisLine: { show: false },
    max: opts.max100 ? 100 : opts.unit === '%' && !opts.stack ? (v: { max: number }) => Math.min(100, Math.ceil((v.max * 1.15) / 10) * 10) : undefined,
    axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => (opts.unit === '%' ? `${v}%` : compact(v)) },
  };
  const legend = series.length > 1;
  const labels = opts.labels ?? (!opts.stack && series.length <= 3);
  const last = series.length - 1;
  return {
    animationDuration: 300,
    grid: { left: 4, right: opts.horizontal ? 46 : 8, top: legend ? 30 : 10, bottom: 4, containLabel: true },
    legend: legend ? { ...t.legend, top: 0, left: 0 } : undefined,
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const i = ps[0].dataIndex;
        return tipTitle(categories[i]) +
          series.map((s) => tipRow(s.color, s.name, opts.unit === '%' ? p1(s.values[i]) : fmt(s.values[i]))).join('') +
          (opts.tipExtra?.(i) ?? '');
      },
    },
    xAxis: opts.horizontal ? val : cat,
    yAxis: opts.horizontal ? { ...cat, inverse: true } : val,
    series: series.map((s, si) => ({
      type: 'bar',
      name: s.name,
      stack: opts.stack ? 'all' : undefined,
      barMaxWidth: opts.barMaxWidth ?? (opts.horizontal ? 14 : 26),
      barGap: '18%',
      itemStyle: { color: s.color, borderColor: opts.stack ? t.c.card : undefined, borderWidth: opts.stack ? 1 : 0 },
      data: s.values.map((v, i) => ({
        value: v,
        itemStyle: {
          color: s.color,
          borderRadius: opts.stack && si !== last ? 0 : opts.horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0],
          opacity: opts.dim?.(i) ? 0.3 : 1,
        },
      })),
      label: {
        show: labels || (opts.stack && opts.unit === '%'),
        position: opts.stack ? 'inside' : opts.horizontal ? 'right' : 'top',
        ...t.label,
        ...(opts.stack ? { color: '#fff', fontWeight: 600 } : {}),
        // Inside a stack, a segment too thin for its figure shows none.
        formatter: (p: { value: number }) => (opts.stack && opts.unit === '%' && p.value < 7 ? '' : show(p.value)),
      },
    })),
  };
}

/* ------------------------------------------------------------------ Population */

/** Youth 16–30 in EICV5 (2018) and EICV7 (2025): everyone, young women and young men. */
export function populationGrowthOption(rounds: Population['rounds'], mode: Mode): EChartsCoreOption {
  const cats = ['All youth', 'Young women', 'Young men'];
  const known = rounds.filter((r) => r.total !== null);
  return bars(mode, cats, known.map((r, i) => ({
    name: `${r.label} (${r.year})`,
    color: ROUND_COLORS[mode][known.length === 1 ? 1 : i],
    values: [r.total ?? 0, r.female ?? 0, r.male ?? 0],
  })), {
    unit: 'count',
    tipExtra: (i) => {
      const [a, b] = known;
      if (!a || !b) return '';
      const from = [a.total, a.female, a.male][i];
      const to = [b.total, b.female, b.male][i];
      return from && to ? `<div style="color:#64748b;margin-top:4px">${to >= from ? '+' : ''}${fmt(to - from)} (${(((to - from) / from) * 100).toFixed(1)}%) since ${a.year}</div>` : '';
    },
  });
}

/* ------------------------------------------------------------------ Economic activity */

/** Share of working youth in each broad branch. */
export function branchDonutOption(rows: Economy['activities'], mode: Mode): EChartsCoreOption {
  const top = [...rows].sort((a, b) => b.share - a.share)[0];
  return donut(mode, rows.map((r) => ({ name: r.activity, value: r.share, color: BRANCH_COLORS[mode][r.activity] ?? '#94a3b8' })), 'working youth', null,
    { percent: true, centreText: top ? `${Math.round(top.share)}%` : '—', centreSub: top ? top.activity.toLowerCase() : '' });
}

/** Branch of work within each group (all, by sex, by area): each row adds up to 100%. */
export function branchByGroupOption(rows: Economy['activities'], mode: Mode): EChartsCoreOption {
  const groups: { label: string; pick: (r: Economy['activities'][number]) => number }[] = [
    { label: 'All working youth', pick: (r) => r.share },
    { label: 'Young women', pick: (r) => r.female },
    { label: 'Young men', pick: (r) => r.male },
    { label: 'Urban areas', pick: (r) => r.urban },
    { label: 'Rural areas', pick: (r) => r.rural },
  ];
  return bars(mode, groups.map((g) => g.label),
    rows.map((r) => ({ name: r.activity, color: BRANCH_COLORS[mode][r.activity] ?? '#94a3b8', values: groups.map((g) => g.pick(r)) })),
    { unit: '%', horizontal: true, stack: true, max100: true });
}

/** Who employs working youth: private, public, households. */
export function employersOption(rows: Economy['employers'], mode: Mode): EChartsCoreOption {
  const colors = mode === 'dark' ? ['#60a5fa', '#fbbf24', '#a78bfa', '#94a3b8'] : ['#2563eb', '#f59e0b', '#7c3aed', '#94a3b8'];
  const top = rows[0];
  return donut(mode, rows.map((r, i) => ({ name: r.sector, value: r.pct, color: colors[i % colors.length] })), 'working youth', null,
    { percent: true, centreText: top ? `${Math.round(top.pct)}%` : '—', centreSub: top ? top.sector.toLowerCase() : '' });
}

/* ------------------------------------------------------------------ Labour */

/** Employed, unemployed and outside the labour force, per survey round. */
export function labourStatusOption(rounds: Labour['rounds'], mode: Mode): EChartsCoreOption {
  const shown = rounds.slice(-2);
  return bars(mode, ['Employed', 'Unemployed', 'Outside labour force'], shown.map((r, i) => ({
    name: r.period,
    color: ROUND_COLORS[mode][shown.length === 1 ? 1 : i],
    values: [r.employed, r.unemployed, r.outside],
  })), { unit: 'count' });
}

/** For each labour status, the share of those youth living in urban and rural areas (one survey round). */
export function labourAreaOption(rows: Labour['byArea'], period: string, mode: Mode): EChartsCoreOption {
  const now = rows.filter((r) => r.period === period);
  const c = URBAN_RURAL[mode];
  return bars(mode, now.map((r) => r.status), [
    { name: 'Urban', color: c.urban, values: now.map((r) => r.urban) },
    { name: 'Rural', color: c.rural, values: now.map((r) => r.rural) },
  ], { unit: '%', horizontal: true, stack: true, max100: true });
}

/** Status of all youth in the latest round, as shares of the youth population. */
export function labourShareOption(round: Labour['rounds'][number], mode: Mode): EChartsCoreOption {
  const items = [
    { name: 'Employed', value: round.employed },
    { name: 'Unemployed', value: round.unemployed },
    { name: 'Outside labour force', value: round.outside },
  ];
  const total = items.reduce((a, b) => a + b.value, 0);
  return donut(mode, items.map((d) => ({ ...d, color: STATUS_COLORS[mode][d.name] })), 'youth', null,
    { centreText: pct(round.employed, total, 0), centreSub: 'employed' });
}

/**
 * Youth by labour force status in each district (estimated counts, stacked): employed, unemployed and outside the
 * labour force, districts with the most youth first. Districts other than the picked one fade.
 */
export function districtStatusOption(
  rows: { id: string; name: string; province: string; employed: number; unemployed: number; outside: number }[],
  selected: string | null,
  mode: Mode,
): EChartsCoreOption {
  const t = chartTheme(mode);
  const c = STATUS_COLORS[mode];
  const sorted = [...rows].sort((a, b) => b.employed + b.unemployed + b.outside - (a.employed + a.unemployed + a.outside) || a.name.localeCompare(b.name));
  const parts = [
    { name: 'Employed', pick: (r: (typeof rows)[number]) => r.employed },
    { name: 'Unemployed', pick: (r: (typeof rows)[number]) => r.unemployed },
    { name: 'Outside labour force', pick: (r: (typeof rows)[number]) => r.outside },
  ];
  return {
    animationDuration: 300,
    grid: { left: 4, right: 12, top: 30, bottom: 4, containLabel: true },
    legend: { ...t.legend, top: 0, left: 0 },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const r = sorted[ps[0].dataIndex];
        const all = r.employed + r.unemployed + r.outside;
        return tipTitle(r.name) + parts.map((p) => tipRow(c[p.name], p.name, `${fmt(Math.round(p.pick(r)))} · ${pct(p.pick(r), all)}`)).join('') +
          tipRow(t.c.muted, 'Youth (16–30)', fmt(Math.round(all))) +
          `<div style="color:${t.c.muted};margin-top:4px">${escapeHtml(r.province)} · estimated from the district rates · click to filter</div>`;
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: { type: 'category', inverse: true, data: sorted.map((r) => r.name), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: parts.map((p, i) => ({
      type: 'bar',
      name: p.name,
      stack: 'status',
      // The series colour too, so the legend matches the bars (they set theirs per bar, to fade some).
      itemStyle: { color: c[p.name] },
      barMaxWidth: 14,
      barCategoryGap: '28%',
      cursor: 'pointer',
      data: sorted.map((r) => ({
        value: Math.round(p.pick(r)),
        itemStyle: {
          color: c[p.name],
          borderColor: t.c.card,
          borderWidth: 1,
          borderRadius: i === parts.length - 1 ? [0, 4, 4, 0] : 0,
          opacity: selected === null || r.id === selected ? 1 : 0.4,
        },
      })),
    })),
  };
}

/* ------------------------------------------------------------------ Education */

/** A per-province indicator at two survey rounds; other provinces fade when one is chosen. */
export function provinceCompareOption(
  rows: { province: string; now: number; before: number | null }[],
  beforeLabel: string | null,
  nowLabel: string,
  highlight: string | null,
  mode: Mode,
): EChartsCoreOption {
  const c = ROUND_COLORS[mode];
  const series: Series[] = [];
  if (beforeLabel && rows.some((r) => r.before !== null)) series.push({ name: beforeLabel, color: c[0], values: rows.map((r) => r.before ?? 0) });
  series.push({ name: nowLabel, color: c[1], values: rows.map((r) => r.now) });
  return bars(mode, rows.map((r) => r.province), series, {
    unit: '%', horizontal: true, dim: highlight ? (i) => rows[i].province !== highlight : undefined,
    tipExtra: (i) => {
      const r = rows[i];
      if (r.before === null) return '';
      const d = r.now - r.before;
      return `<div style="color:#64748b;margin-top:4px">${d >= 0 ? '+' : ''}${d.toFixed(1)} points since ${beforeLabel}</div>`;
    },
  });
}

/** Promotion, repetition and dropout per school level. */
export function schoolRatesOption(rows: Education['rates'], mode: Mode): EChartsCoreOption {
  const dark = mode === 'dark';
  return bars(mode, rows.map((r) => r.level), [
    { name: 'Promotion', color: dark ? '#4ade80' : '#16a34a', values: rows.map((r) => r.promotion) },
    { name: 'Repetition', color: dark ? '#fbbf24' : '#f59e0b', values: rows.map((r) => r.repetition) },
    { name: 'Dropout', color: dark ? '#fb7185' : '#e11d48', values: rows.map((r) => r.dropout) },
  ], { unit: '%' });
}

/** Higher learning graduates per academic year, women and men stacked, with the total on top. */
export function graduatesOption(rows: Education['graduates'], mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  const sex = SEX_COLORS[mode];
  return {
    animationDuration: 300,
    grid: { left: 4, right: 8, top: 34, bottom: 4, containLabel: true },
    legend: { ...t.legend, top: 0, left: 0 },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const r = rows[ps[0].dataIndex];
        const total = r.male + r.female;
        return tipTitle(r.year) + tipRow(sex.female, 'Women', `${fmt(r.female)} · ${pct(r.female, total)}`) +
          tipRow(sex.male, 'Men', `${fmt(r.male)} · ${pct(r.male, total)}`) + tipRow(t.c.muted, 'All graduates', fmt(total));
      },
    },
    xAxis: { type: 'category', data: rows.map((r) => r.year), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    yAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    series: [
      { type: 'bar', name: 'Women', stack: 'g', barMaxWidth: 30, data: rows.map((r) => r.female), itemStyle: { color: sex.female, borderColor: t.c.card, borderWidth: 1 } },
      {
        type: 'bar', name: 'Men', stack: 'g', barMaxWidth: 30, data: rows.map((r) => r.male), itemStyle: { color: sex.male, borderRadius: [4, 4, 0, 0], borderColor: t.c.card, borderWidth: 1 },
        label: { show: true, position: 'top', ...t.label, formatter: (p: { dataIndex: number }) => compact(rows[p.dataIndex].male + rows[p.dataIndex].female) },
      },
    ],
  };
}

/* ------------------------------------------------------------------ ICT */

export function internetOption(rows: Ict['internet'], mode: Mode): EChartsCoreOption {
  const c = URBAN_RURAL[mode];
  const color = (area: string) => (area === 'Urban' ? c.urban : area === 'Rural' ? c.rural : chartTheme(mode).c.accent);
  const t = chartTheme(mode);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 8, top: 10, bottom: 4, containLabel: true },
    tooltip: { ...t.tooltip, trigger: 'axis', axisPointer: t.axisPointer, formatter: (ps: { dataIndex: number }[]) => tipTitle(rows[ps[0].dataIndex].area) + tipRow(color(rows[ps[0].dataIndex].area), 'Youth using the internet', p1(rows[ps[0].dataIndex].pct)) },
    xAxis: { type: 'category', data: rows.map((r) => r.area), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    yAxis: { type: 'value', max: 100, ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => `${v}%` } },
    series: [{
      type: 'bar',
      barMaxWidth: 46,
      data: rows.map((r) => ({ value: r.pct, itemStyle: { color: color(r.area), borderRadius: [4, 4, 0, 0] } })),
      label: { show: true, position: 'top', ...t.label, formatter: (p: { value: number }) => p1(p.value) },
    }],
  };
}

/* ------------------------------------------------------------------ NEET */

/** NEET young women and men per survey round (from each sex's share of the NEET total). */
export function neetSexRoundsOption(rounds: Neet['rounds'], mode: Mode): EChartsCoreOption {
  const sex = SEX_COLORS[mode];
  const split = rounds.map(neetBySex);
  return bars(mode, rounds.map((r) => r.period), [
    { name: 'Young women', color: sex.female, values: split.map((s) => s.female) },
    { name: 'Young men', color: sex.male, values: split.map((s) => s.male) },
  ], {
    unit: 'count', stack: true, labels: true,
    // Two or three rounds only: bars wide enough to hold "675.4k" inside them.
    barMaxWidth: 72,
    tipExtra: (i) => `<div style="color:#64748b;margin-top:4px">NEET rate ${p1(rounds[i].rate)} · ${fmt(rounds[i].count)} youth</div>`,
  });
}

/** Highest education attained by NEET youth, per survey round. */
export function neetEducationOption(rounds: Neet['byEducation'], mode: Mode): EChartsCoreOption {
  const shown = rounds.slice(-2);
  const levels = shown.at(-1)?.levels.map((l) => l.level) ?? [];
  return bars(mode, levels, shown.map((r, i) => ({
    name: r.period,
    color: ROUND_COLORS[mode][shown.length === 1 ? 1 : i],
    values: levels.map((l) => r.levels.find((x) => x.level === l)?.pct ?? 0),
  })), { unit: '%', horizontal: true });
}

/**
 * The NEET rate within each group of youth, in blocks (sex, education, subsistence farming) under a heading
 * each, against a dashed line at the national rate.
 */
export function neetGroupsOption(groups: NeetGroup[], national: { rate: number; period: string } | null, mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  const sex = SEX_COLORS[mode];
  const colorOf = (g: NeetGroup) => {
    if (/^sex/i.test(g.category)) return /female|women/i.test(g.group) ? sex.female : sex.male;
    if (/agricult|farm/i.test(g.category)) return /did not/i.test(g.group) ? (mode === 'dark' ? '#64748b' : '#94a3b8') : BRANCH_COLORS[mode].Agriculture;
    return ROUND_COLORS[mode][1];
  };
  // A heading row (no bar) before each block, when there is more than one block.
  const blocks = new Set(groups.map((g) => g.category)).size > 1;
  const rows: ({ heading: string } | { g: NeetGroup })[] = [];
  for (const g of groups) {
    if (blocks && !rows.some((r) => 'heading' in r && r.heading === g.category)) rows.push({ heading: g.category });
    rows.push({ g });
  }
  // Axis labels are unique per row (two blocks could share a group name).
  const keys = rows.map((_, i) => `${i}`);
  const top = Math.max(national?.rate ?? 0, ...groups.map((g) => g.rate));
  return {
    animationDuration: 300,
    grid: { left: 4, right: 46, top: national ? 22 : 6, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'item',
      formatter: (p: { dataIndex: number }) => {
        const r = rows[p.dataIndex];
        if (!('g' in r)) return '';
        return tipTitle(`${r.g.category}: ${r.g.group}`) + tipRow(colorOf(r.g), 'NEET rate', p1(r.g.rate)) +
          (national ? `<div style="color:${t.c.muted};margin-top:4px">Rwanda ${escapeHtml(national.period)}: ${p1(national.rate)}</div>` : '');
      },
    },
    xAxis: {
      type: 'value', ...t.axis, axisLine: { show: false },
      max: Math.min(100, Math.ceil((top * 1.12) / 5) * 5),
      axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => `${v}%` },
    },
    yAxis: {
      type: 'category', data: keys, inverse: true, ...t.axis, axisTick: { show: false },
      axisLabel: {
        ...t.axis.axisLabel,
        color: t.c.ink2,
        formatter: (k: string) => {
          const r = rows[Number(k)];
          return 'heading' in r ? `{h|${r.heading.toUpperCase()}}` : r.g.group;
        },
        rich: { h: { color: t.c.muted, fontWeight: 700, fontSize: 10, padding: [6, 0, 0, 0] } },
      },
    },
    series: [{
      type: 'bar',
      name: 'NEET rate',
      barMaxWidth: 14,
      data: rows.map((r) => ('g' in r
        ? { value: r.g.rate, itemStyle: { color: colorOf(r.g), borderRadius: [0, 4, 4, 0] } }
        : { value: null })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number | null }) => (p.value === null ? '' : p1(p.value)) },
      markLine: national ? {
        silent: true, symbol: 'none',
        lineStyle: { color: t.c.muted, type: 'dashed', width: 1 },
        label: { formatter: `Rwanda ${p1(national.rate)}`, position: 'end', color: t.c.muted, fontSize: 10 },
        data: [{ xAxis: national.rate }],
      } : undefined,
    }],
  };
}

/** Poverty: youth against the whole population. */
export function povertyOption(p: Neet['poverty'], mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  return bars(mode, ['Below the poverty line', 'In extreme poverty'], [
    { name: 'Youth', color: t.c.accent, values: [p.youthBelowLine ?? 0, p.youthExtreme ?? 0] },
    { name: 'Whole population', color: mode === 'dark' ? '#64748b' : '#94a3b8', values: [p.overallBelowLine ?? 0, p.overallExtreme ?? 0] },
  ], { unit: '%' });
}

/* ------------------------------------------------------------------ Youth centres */

export function themeDonutOption(s: CentreSummary, mode: Mode): EChartsCoreOption {
  return donut(mode, s.byTheme.map((x) => ({ name: x.label, value: x.total, color: THEME_COLORS[mode][x.id] })), 'attendances');
}

/** Attendances per programme (women, men, sex not recorded), coloured by theme in the tooltip. */
export function programmeOption(s: CentreSummary, mode: Mode, limit = 15): EChartsCoreOption {
  const t = chartTheme(mode);
  const sex = SEX_COLORS[mode];
  const rows = s.byProgramme.slice(0, limit);
  const themeLabel = (id: ThemeId) => THEMES.find((x) => x.id === id)?.label ?? '';
  const other = rows.map((r) => Math.max(0, r.total - r.male - r.female));
  const series: Series[] = [
    { name: 'Young women', color: sex.female, values: rows.map((r) => r.female) },
    { name: 'Young men', color: sex.male, values: rows.map((r) => r.male) },
  ];
  if (other.some((v) => v > 0)) series.push({ name: 'Sex not recorded', color: mode === 'dark' ? '#64748b' : '#cbd5e1', values: other });
  const opt = bars(mode, rows.map((r) => r.name), series, {
    unit: 'count', horizontal: true, stack: true, labels: false,
    tipExtra: (i) => `<div style="margin-top:4px;color:${t.c.muted}"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${THEME_COLORS[mode][rows[i].theme]};margin-right:6px"></span>${escapeHtml(themeLabel(rows[i].theme))} · ${fmt(rows[i].total)} in all</div>`,
  }) as { series: Record<string, unknown>[]; yAxis: Record<string, unknown> };
  // The total at the end of each bar.
  const lastSeries = opt.series[opt.series.length - 1];
  lastSeries.label = { show: true, position: 'right', ...t.label, formatter: (p: { dataIndex: number }) => compact(rows[p.dataIndex].total) };
  opt.yAxis = { ...opt.yAxis, axisLabel: { ...(opt.yAxis.axisLabel as object), width: 170, overflow: 'truncate' } };
  return opt as unknown as EChartsCoreOption;
}

/** Attendances per month of the reporting year (July to June). */
export function monthsOption(s: CentreSummary, mode: Mode): EChartsCoreOption {
  const sex = SEX_COLORS[mode];
  const series: Series[] = [
    { name: 'Young women', color: sex.female, values: s.byMonth.map((m) => m.female) },
    { name: 'Young men', color: sex.male, values: s.byMonth.map((m) => m.male) },
  ];
  if (s.byMonth.some((m) => m.other > 0)) series.push({ name: 'Sex not recorded', color: mode === 'dark' ? '#64748b' : '#cbd5e1', values: s.byMonth.map((m) => m.other) });
  return bars(mode, [...FISCAL_MONTHS], series, {
    unit: 'count', stack: true, labels: false,
    tipExtra: (i) => {
      const m = s.byMonth[i];
      return `<div style="color:#64748b;margin-top:4px">${fmt(m.female + m.male + m.other)} attendances</div>`;
    },
  });
}

/** Attendances per centre; centres outside the picked district or province fade. */
export function centresOption(s: CentreSummary, mode: Mode, highlight: (id: string | null) => boolean): EChartsCoreOption {
  const t = chartTheme(mode);
  const rows = s.byCentre;
  return {
    animationDuration: 300,
    grid: { left: 4, right: 52, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const r = rows[ps[0].dataIndex];
        return tipTitle(r.name) + tipRow(t.c.accent, 'Attendances', fmt(r.total)) +
          (r.male + r.female > 0 ? tipRow(SEX_COLORS[mode].female, 'Young women', pct(r.female, r.male + r.female)) : '');
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: { type: 'category', inverse: true, data: rows.map((r) => r.name), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: [{
      type: 'bar',
      barMaxWidth: 12,
      data: rows.map((r) => ({ value: r.total, itemStyle: { color: t.c.accent, borderRadius: [0, 4, 4, 0], opacity: highlight(r.id) ? 1 : 0.35 } })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => compact(p.value) },
    }],
  };
}
