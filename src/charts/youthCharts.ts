import type { EChartsCoreOption } from 'echarts/core';
import { AGE_GROUPS, ageCounts, groupCount, groupLabel, sexNoun, type AgeFilter, type District, type SexFilter } from '../data/youth';
import { compact, fmt, pct } from '../lib/format';
import type { Mode } from '../theme';
import { FONT, chartTheme, escapeHtml, tipRow, tipTitle } from './base';

/** Ordinal cobalt steps for the three age groups (youngest lightest). */
export const AGE_COLORS = {
  light: ['#93b4fd', '#3b82f6', '#1e40af'],
  dark: ['#bfdbfe', '#60a5fa', '#2563eb'],
} as const;

/** Male / female: cobalt and amber stay distinct for common colour-vision deficiencies. */
export const SEX_COLORS = {
  light: { male: '#2563eb', female: '#f59e0b' },
  dark: { male: '#60a5fa', female: '#fbbf24' },
} as const;

/** "Kigali", "Eastern" …: province names short enough for legends (and the source's "Estern" typo fixed). */
export function shortProvince(name: string): string {
  const s = String(name ?? '').trim().replace(/^Estern\b/, 'Eastern').replace(/\s*Province$/i, '');
  return /kigali/i.test(s) ? 'Kigali' : s;
}

const PROVINCE_COLORS = ['#2563eb', '#f59e0b', '#16a34a', '#7c3aed', '#e11d48', '#0891b2'];
/** Each province keeps its colour (the order they had by youth population), whatever a filter does to their sizes. */
const PROVINCE_ORDER = ['Eastern', 'Western', 'Southern', 'Kigali', 'Northern'];

/** All districts ranked by youth population; the selected one stays bright. */
export function districtRankOption(
  districts: District[], selected: string | null, mode: Mode, age: AgeFilter = 'all', sex: SexFilter = 'all',
): EChartsCoreOption {
  const t = chartTheme(mode);
  const value = (d: District) => groupCount(d, age, sex);
  const sorted = [...districts].sort((a, b) => value(b) - value(a));
  const whole = age === 'all' && sex === 'all';
  const label = groupLabel(age, sex);
  // Women and men in their colours, as in the age-by-sex chart; everyone in the page accent.
  const color = sex === 'all' ? t.c.accent : SEX_COLORS[mode][sex];
  return {
    animationDuration: 300,
    grid: { left: 4, right: 52, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const d = sorted[ps[0].dataIndex];
        return tipTitle(d.name) + tipRow(color, label, fmt(value(d))) +
          (whole ? '' : `<div style="color:${t.c.muted}">${pct(value(d), d.total)} of the district's ${fmt(d.total)} youth</div>`) +
          `<div style="color:${t.c.muted};margin-top:4px">${escapeHtml(d.province)} · click to filter</div>`;
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: { type: 'category', inverse: true, data: sorted.map((d) => d.name), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: [{
      type: 'bar',
      name: label,
      barMaxWidth: 12,
      barCategoryGap: '28%',
      cursor: 'pointer',
      data: sorted.map((d) => ({
        value: value(d),
        itemStyle: { color, borderRadius: [0, 4, 4, 0], opacity: selected === null || d.id === selected ? 1 : 0.45 },
      })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => compact(p.value) },
    }],
  };
}

/** NEET colours: warm, so the indicator does not read like the blue population scale. */
export const NEET_COLOR = { light: '#d97706', dark: '#fbbf24' } as const;

export interface NeetRow {
  id: string;
  name: string;
  province: string;
  neet: number;
  unemployment: number | null;
  /** Whether unemployment is the youth rate (NISR) rather than everyone 16+ (LFS). */
  unemploymentYouth?: boolean;
  earnings: number | null;
  /** NEET youth by sex (interim figures from the youth layer), or null. */
  bySex?: { female: number; male: number } | null;
}

/**
 * Districts by youth NEET rate, highest first (Labour Force Survey district table); with a sex picked,
 * by the number of NEET young women or men instead.
 */
export function neetRankOption(rows: NeetRow[], selected: string | null, mode: Mode, year: number | null, sex: SexFilter = 'all'): EChartsCoreOption {
  const t = chartTheme(mode);
  const counts = sex !== 'all';
  const value = (d: NeetRow) => (counts ? d.bySex?.[sex as 'female' | 'male'] ?? 0 : d.neet);
  const sorted = [...rows].filter((d) => !counts || d.bySex).sort((a, b) => value(b) - value(a));
  const color = counts ? SEX_COLORS[mode][sex as 'female' | 'male'] : NEET_COLOR[mode];
  const who = sex === 'female' ? 'NEET young women' : 'NEET young men';
  const show = (v: number) => (counts ? compact(v) : `${v.toFixed(1)}%`);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 44, top: 4, bottom: 4, containLabel: true },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const d = sorted[ps[0].dataIndex];
        return tipTitle(d.name) + tipRow(NEET_COLOR[mode], 'Youth NEET', `${d.neet.toFixed(1)}%`) +
          (d.bySex
            ? tipRow(SEX_COLORS[mode].female, 'NEET young women', fmt(d.bySex.female)) + tipRow(SEX_COLORS[mode].male, 'NEET young men', fmt(d.bySex.male))
            : '') +
          (d.unemployment !== null ? tipRow(t.c.muted, d.unemploymentYouth ? 'Youth unemployment' : 'Unemployment (16+)', `${d.unemployment.toFixed(1)}%`) : '') +
          (d.earnings !== null ? tipRow(t.c.muted, 'Median monthly earnings', `${fmt(d.earnings)} RWF`) : '') +
          `<div style="color:${t.c.muted};margin-top:4px">${escapeHtml(d.province)}${year ? ` · LFS ${year}` : ''} · click to filter</div>`;
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => (counts ? compact(v) : `${v}%`) } },
    yAxis: { type: 'category', inverse: true, data: sorted.map((d) => d.name), ...t.axis, axisLabel: { ...t.axis.axisLabel, color: t.c.ink2 } },
    series: [{
      type: 'bar',
      name: counts ? who : 'NEET',
      barMaxWidth: 12,
      barCategoryGap: '28%',
      cursor: 'pointer',
      data: sorted.map((d) => ({
        value: value(d),
        itemStyle: { color, borderRadius: [0, 4, 4, 0], opacity: selected === null || d.id === selected ? 1 : 0.45 },
      })),
      label: { show: true, position: 'right', ...t.label, formatter: (p: { value: number }) => show(p.value) },
    }],
  };
}

/** Education levels, lowest to highest: one teal hue, light to dark (brighter for more education in dark mode). */
export const EDUCATION_COLORS = {
  light: ['#99f6e4', '#2dd4bf', '#14b8a6', '#0f766e', '#134e4a'],
  dark: ['#134e4a', '#0f766e', '#14b8a6', '#2dd4bf', '#99f6e4'],
} as const;

export interface EducationRow {
  id: string;
  name: string;
  province: string;
  /** People per level, lowest first (EDUCATION_LEVELS' order), and their total. */
  counts: number[];
  total: number;
}

/**
 * Highest level completed per district, as shares of 100%, ranked by the share who completed upper secondary or
 * more. The picked district stays strong.
 */
export function educationOption(rows: EducationRow[], levels: readonly string[], selected: string | null, mode: Mode): EChartsCoreOption {
  const t = chartTheme(mode);
  const share = (d: EducationRow, i: number) => (d.total ? (d.counts[i] / d.total) * 100 : 0);
  const upper = (d: EducationRow) => share(d, 3) + share(d, 4);
  const sorted = rows.filter((d) => d.total > 0).sort((a, b) => upper(b) - upper(a) || a.name.localeCompare(b.name));
  return {
    animationDuration: 300,
    grid: { left: 4, right: 12, top: 30, bottom: 4, containLabel: true },
    legend: { ...t.legend, top: 0, left: 0 },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const d = sorted[ps[0].dataIndex];
        return tipTitle(d.name) +
          levels.map((l, i) => tipRow(EDUCATION_COLORS[mode][i], l, `${share(d, i).toFixed(1)}% · ${fmt(d.counts[i])}`)).join('') +
          `<div style="color:${t.c.muted};margin-top:4px">Upper secondary or more: ${upper(d).toFixed(1)}%</div>` +
          `<div style="color:${t.c.muted}">${escapeHtml(d.province)} · ${fmt(d.total)} people · click to filter</div>`;
      },
    },
    xAxis: { type: 'value', max: 100, ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => `${v}%` } },
    yAxis: {
      type: 'category', inverse: true, data: sorted.map((d) => d.name), ...t.axis,
      axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, fontWeight: (v: string) => (sorted.find((d) => d.id === selected)?.name === v ? 600 : 400) },
    },
    series: levels.map((l, i) => ({
      type: 'bar',
      name: l,
      stack: 'education',
      barMaxWidth: 14,
      cursor: 'pointer',
      data: sorted.map((d) => ({ value: share(d, i), itemStyle: { opacity: selected === null || d.id === selected ? 1 : 0.4 } })),
      // A thin card-coloured gap between levels keeps neighbouring steps apart.
      itemStyle: { color: EDUCATION_COLORS[mode][i], borderColor: t.c.card, borderWidth: 1, borderRadius: i === levels.length - 1 ? [0, 4, 4, 0] : 0 },
    })),
  };
}

export interface DonutOptions {
  /** Centre figure and caption, in place of the total. */
  centreText?: string;
  centreSub?: string;
  /** The values are already percentages: the tooltip shows only the share. */
  percent?: boolean;
}

export function donut(mode: Mode, data: { name: string; value: number; color: string }[], center: string, highlight: string | null = null, opts: DonutOptions = {}): EChartsCoreOption {
  const t = chartTheme(mode);
  const total = data.reduce((s, d) => s + d.value, 0);
  // With a slice chosen, the centre shows its share and the other slices fade.
  const picked = highlight ? data.find((d) => d.name === highlight) : undefined;
  return {
    animationDuration: 300,
    tooltip: {
      ...t.tooltip,
      trigger: 'item',
      formatter: (p: { name: string; value: number; color: string }) =>
        tipTitle(p.name) + (opts.percent
          ? tipRow(p.color, center.charAt(0).toUpperCase() + center.slice(1), `${p.value.toFixed(1)}%`)
          : tipRow(p.color, center.charAt(0).toUpperCase() + center.slice(1), fmt(p.value)) + tipRow(p.color, 'Share', pct(p.value, total))),
    },
    // The legend starts to the right of the ring so labels never run into it.
    legend: { ...t.legend, orient: 'vertical', left: '52%', top: 'middle', itemGap: 8, formatter: (n: string) => {
      const d = data.find((x) => x.name === n);
      return `${n}  ${d ? pct(d.value, total, 0) : ''}`;
    } },
    title: {
      text: picked ? pct(picked.value, total, 0) : opts.centreText ?? compact(total),
      subtext: picked ? picked.name : opts.centreSub ?? center,
      left: '25%',
      top: '39%',
      textAlign: 'center',
      textStyle: { color: t.c.ink, fontFamily: FONT, fontSize: 17, fontWeight: 600 },
      subtextStyle: { color: t.c.muted, fontFamily: FONT, fontSize: 11 },
    },
    series: [{
      type: 'pie',
      radius: ['54%', '78%'],
      center: ['26%', '50%'],
      avoidLabelOverlap: true,
      label: { show: false },
      itemStyle: { borderColor: t.c.card, borderWidth: 2, borderRadius: 4 },
      data: data.map((d) => ({ name: d.name, value: d.value, itemStyle: { color: d.color, opacity: picked && d !== picked ? 0.25 : 1 } })),
    }],
    // Phone-width cards: a smaller ring further left, and long legend names wrap instead of running off the card.
    media: [{
      query: { maxWidth: 400 },
      option: {
        legend: { left: '46%', itemGap: 6, textStyle: { width: 130, overflow: 'break', lineHeight: 14 } },
        title: { left: '22%' },
        series: [{ center: ['22%', '50%'], radius: ['48%', '70%'] }],
      },
    }],
  };
}

/**
 * National youth (or one age/sex group) by province; province (a full name or 'all') is emphasised when chosen.
 * Colours follow the province's name, so a filter that reorders the slices never repaints them.
 */
export function provinceOption(byProvince: { name: string; total: number }[], mode: Mode, province = 'all', caption = 'youth'): EChartsCoreOption {
  const others = byProvince.map((p) => shortProvince(p.name)).filter((n) => !PROVINCE_ORDER.includes(n)).sort();
  const colorOf = (n: string) => PROVINCE_COLORS[(PROVINCE_ORDER.includes(n) ? PROVINCE_ORDER.indexOf(n) : PROVINCE_ORDER.length + others.indexOf(n)) % PROVINCE_COLORS.length];
  return donut(mode, byProvince.map((p) => ({ name: shortProvince(p.name), value: p.total, color: colorOf(shortProvince(p.name)) })), caption,
    province === 'all' ? null : shortProvince(province));
}

/**
 * A rate per province as a donut. Rates do not add up to a whole, so each slice is the number of youth the rate
 * counts (unemployed or NEET youth), which do add up to Rwanda's total; the legend and tooltip give each
 * province's rate. A chosen province is emphasised.
 */
export function provinceRateOption(
  rows: { name: string; count: number; base: number }[],
  mode: Mode,
  province: string,
  opts: { centreText: string; centreSub: string; countLabel: string; rateLabel: string; baseLabel: string },
): EChartsCoreOption {
  const t = chartTheme(mode);
  const names = rows.map((r) => shortProvince(r.name));
  const others = names.filter((n) => !PROVINCE_ORDER.includes(n)).sort();
  const colorOf = (n: string) => PROVINCE_COLORS[(PROVINCE_ORDER.includes(n) ? PROVINCE_ORDER.indexOf(n) : PROVINCE_ORDER.length + others.indexOf(n)) % PROVINCE_COLORS.length];
  const rate = (r: { count: number; base: number }) => (r.base ? (r.count / r.base) * 100 : 0);
  const byName = new Map(rows.map((r) => [shortProvince(r.name), r]));
  const total = rows.reduce((a, r) => a + r.count, 0);
  const base = donut(mode, rows.map((r) => ({ name: shortProvince(r.name), value: r.count, color: colorOf(shortProvince(r.name)) })), opts.countLabel,
    province === 'all' ? null : shortProvince(province), { centreText: opts.centreText, centreSub: opts.centreSub }) as Record<string, unknown>;
  const picked = province === 'all' ? null : byName.get(shortProvince(province));
  return {
    ...base,
    // The centre keeps the rate (not the slice's share of the count) when a province is chosen.
    title: { ...(base.title as object), text: picked ? `${rate(picked).toFixed(1)}%` : opts.centreText, subtext: picked ? shortProvince(picked.name) : opts.centreSub },
    legend: {
      ...(base.legend as object),
      formatter: (n: string) => {
        const r = byName.get(n);
        return `${n}  ${r ? `${rate(r).toFixed(1)}%` : ''}`;
      },
    },
    tooltip: {
      ...t.tooltip,
      trigger: 'item',
      formatter: (p: { name: string; color: string }) => {
        const r = byName.get(p.name);
        if (!r) return tipTitle(p.name);
        return tipTitle(p.name) + tipRow(p.color, opts.rateLabel, `${rate(r).toFixed(1)}%`) +
          tipRow(p.color, opts.countLabel.charAt(0).toUpperCase() + opts.countLabel.slice(1), `${fmt(Math.round(r.count))} · ${pct(r.count, total)} of Rwanda's`) +
          tipRow(t.c.muted, opts.baseLabel, fmt(Math.round(r.base)));
      },
    },
  };
}

/** Youth per age group (for one sex, if the caption says so); a picked age group is emphasised. */
export function ageOption(byAge: [number, number, number] | number[], mode: Mode, age: AgeFilter = 'all', caption = 'youth'): EChartsCoreOption {
  return donut(mode, AGE_GROUPS.map((g, i) => ({ name: g, value: byAge[i] ?? 0, color: AGE_COLORS[mode][i] })), caption, age === 'all' ? null : AGE_GROUPS[age]);
}

/**
 * Highest level of education completed in one place (people per level, lowest first), as a donut in the teal
 * ramp. The centre gives the share who completed upper secondary or more.
 */
export function educationMixOption(counts: number[], levels: readonly string[], mode: Mode): EChartsCoreOption {
  const total = counts.reduce((a, b) => a + b, 0);
  const upper = (counts[3] ?? 0) + (counts[4] ?? 0);
  return donut(mode, levels.map((l, i) => ({ name: l, value: counts[i] ?? 0, color: EDUCATION_COLORS[mode][i] })), 'people', null,
    { centreText: total ? pct(upper, total, 0) : '—', centreSub: 'upper sec. +' });
}

/** Both sexes side by side per age group, kept for comparison; the age group and sex not picked fade. */
export function ageSexOption(sexByAge: { male: number[]; female: number[] }, mode: Mode, age: AgeFilter = 'all', sex: SexFilter = 'all'): EChartsCoreOption {
  const t = chartTheme(mode);
  const col = SEX_COLORS[mode];
  const faded = (k: 'male' | 'female', i: number) => (sex !== 'all' && sex !== k) || (age !== 'all' && age !== i);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 8, top: 34, bottom: 4, containLabel: true },
    legend: { ...t.legend, top: 0, left: 0 },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const i = ps[0].dataIndex;
        const m = sexByAge.male[i];
        const f = sexByAge.female[i];
        return tipTitle(`Age ${AGE_GROUPS[i]}`) + tipRow(col.male, 'Male', `${fmt(m)} · ${pct(m, m + f)}`) + tipRow(col.female, 'Female', `${fmt(f)} · ${pct(f, m + f)}`);
      },
    },
    xAxis: {
      type: 'category', data: [...AGE_GROUPS], ...t.axis,
      axisLabel: { ...t.axis.axisLabel, color: t.c.ink2, fontWeight: (v: string) => (age !== 'all' && v === AGE_GROUPS[age] ? 600 : 400) },
    },
    yAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    series: (['male', 'female'] as const).map((k) => ({
      type: 'bar',
      name: k === 'male' ? 'Male' : 'Female',
      data: sexByAge[k].map((v, i) => ({
        value: v,
        itemStyle: { opacity: faded(k, i) ? 0.22 : 1 },
        label: { color: faded(k, i) ? t.c.muted : undefined },
      })),
      barMaxWidth: 26,
      barGap: '12%',
      itemStyle: { color: col[k], borderRadius: [4, 4, 0, 0] },
      label: { show: true, position: 'top', ...t.label, formatter: (p: { value: number }) => compact(p.value) },
    })),
  };
}

/**
 * Age-group composition per district (of one sex, or both), stacked; top 10 by that group unless showAll.
 * A picked age group stays strong and the others fade.
 */
export function ageMixOption(districts: District[], selected: string | null, mode: Mode, showAll: boolean, age: AgeFilter = 'all', sex: SexFilter = 'all'): EChartsCoreOption {
  const t = chartTheme(mode);
  const counts = new Map(districts.map((d) => [d.id, ageCounts(d, sex)]));
  const sum = (d: District) => counts.get(d.id)!.reduce((a, b) => a + b, 0);
  // Ranked by the picked age group when there is one, so the strong segment reads as a ranking.
  const rankBy = (d: District) => (age === 'all' ? sum(d) : counts.get(d.id)![age]);
  const sorted = [...districts].sort((a, b) => rankBy(b) - rankBy(a));
  let rows = showAll ? sorted : sorted.slice(0, 10);
  const sel = sorted.find((d) => d.id === selected);
  if (sel && !rows.includes(sel)) rows = [...rows.slice(0, 9), sel];
  const keys = [0, 1, 2] as const;
  const who = sexNoun(sex);
  return {
    animationDuration: 300,
    grid: { left: 4, right: 12, top: 30, bottom: 4, containLabel: true },
    legend: { ...t.legend, top: 0, left: 0 },
    tooltip: {
      ...t.tooltip,
      trigger: 'axis',
      axisPointer: t.axisPointer,
      formatter: (ps: { dataIndex: number }[]) => {
        const d = rows[ps[0].dataIndex];
        const c = counts.get(d.id)!;
        return tipTitle(sex === 'all' ? d.name : `${d.name} · ${who}`) + keys.map((i) => tipRow(AGE_COLORS[mode][i], AGE_GROUPS[i], `${fmt(c[i])} · ${pct(c[i], sum(d))}`)).join('');
      },
    },
    xAxis: { type: 'value', ...t.axis, axisLine: { show: false }, axisLabel: { ...t.axis.axisLabel, formatter: (v: number) => compact(v) } },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((d) => d.name),
      ...t.axis,
      axisLabel: {
        ...t.axis.axisLabel,
        color: t.c.ink2,
        fontWeight: (v: string) => (sel && v === sel.name ? 600 : 400),
      },
    },
    series: keys.map((i) => ({
      type: 'bar',
      name: AGE_GROUPS[i],
      stack: 'age',
      barMaxWidth: 14,
      cursor: 'pointer',
      data: rows.map((d) => {
        const strong = (selected === null || d.id === selected) && (age === 'all' || age === i);
        return { value: counts.get(d.id)![i], itemStyle: { opacity: strong ? 1 : age !== 'all' && age !== i ? 0.2 : 0.45 } };
      }),
      itemStyle: { color: AGE_COLORS[mode][i], borderRadius: i === 2 ? [0, 4, 4, 0] : 0 },
    })),
  };
}
