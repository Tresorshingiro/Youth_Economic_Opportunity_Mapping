import { useEffect, useMemo, useRef, useState } from 'react';
import FloatingClear from '../components/FloatingClear';
import YouthTabs from '../components/YouthTabs';
import { useYouthTab } from '../hooks/useYouthTab';
import { useYouthStats } from '../hooks/useYouthStats';
import { districtStatusOption } from '../charts/statsCharts';
import { EconomyTab, EducationTab, IctTab, LabourTab, NeetTab, type ScopeNeet, type ScopeStatus } from './youth/StatsTabs';
import CentresTab from './youth/CentresTab';
import { AlertTriangle, FilterX, Info } from 'lucide-react';
import EChart from '../components/EChart';
import { ChartCard, KpiCard, ShareBar } from '../components/Cards';
import { rankOption } from '../charts/districtCharts';
import { opportunitiesByDistrict, perThousand } from '../data/districtIndicators';
import { useLayerStats } from '../hooks/useLayerStats';
import { NEET_COLOR, SEX_COLORS, ageMixOption, ageOption, ageSexOption, districtRankOption, educationMixOption, educationOption, neetRankOption, provinceOption, provinceRateOption } from '../charts/youthCharts';
import Segmented from '../components/Segmented';
import { useDistrictLabour } from '../hooks/useDistrictLabour';
import { neetRank } from '../data/labour';
import { EDUCATION_LEVELS } from '../data/nisr';
import { useYouthIndicators } from '../hooks/useYouthIndicators';
import { useDistricts } from '../hooks/useDistricts';
import { useDistrictSelection } from '../hooks/useDistrictSelection';
import { AGE_GROUPS, groupCount, groupLabel, provinceForSelection, provinceGroups, sexNoun, summarize, type AgeFilter, type SexFilter } from '../data/youth';
import { compact, fmt, pct } from '../lib/format';
import { useTheme } from '../theme';
import YouthMap, { RAMPS, type CustomMetric } from '../maps/YouthMap';
import { shortProvince } from '../data/stats';

/** 1st, 2nd, 3rd, 4th, 11th, 21st … */
const ordinal = (n: number) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
};

export default function YouthPage() {
  const { mode } = useTheme();
  const { districts, loading, error } = useDistricts();
  const [selected, select] = useDistrictSelection();
  const [province, setProvince] = useState<string>('all');
  const [showAllMix, setShowAllMix] = useState(false);
  const controlsRef = useRef<HTMLDivElement>(null);

  // A district outside the chosen province (map click, chart click, or a shared link) widens the scope,
  // so the labels and the numbers always describe the same place.
  useEffect(() => {
    const next = provinceForSelection(province, selected, districts);
    if (next !== province) setProvince(next);
  }, [province, selected, districts]);

  const provinces = useMemo(() => [...new Set(districts.map((d) => d.province))].sort(), [districts]);
  const scoped = useMemo(() => (province === 'all' ? districts : districts.filter((d) => d.province === province)), [districts, province]);
  const national = useMemo(() => (districts.length ? summarize(districts, null) : null), [districts]);
  const summary = useMemo(() => (scoped.length ? summarize(scoped, selected) : null), [scoped, selected]);
  const sel = districts.find((d) => d.id === selected) ?? null;

  const { labour, loading: labourLoading, failed: labourFailed } = useDistrictLabour(districts);
  // NISR: youth (not 16+) unemployment, employment and participation, and education completed.
  const { indicators, loading: nisrLoading } = useYouthIndicators();
  const hasYouthRates = indicators.size > 0;
  const [age, setAge] = useState<AgeFilter>('all');
  const [sex, setSex] = useState<SexFilter>('all');
  // The chosen group in the picked district (with its rank in the scope), or the district with the most of it.
  const groupNote = useMemo(() => {
    if (age === 'all' && sex === 'all') return null;
    const ranked = [...scoped].sort((a, b) => groupCount(b, age, sex) - groupCount(a, age, sex));
    const picked = ranked.findIndex((d) => d.id === selected);
    if (picked >= 0) {
      const d = ranked[picked];
      return { kind: 'picked' as const, name: d.name, n: groupCount(d, age, sex), share: pct(groupCount(d, age, sex), d.total), rank: picked + 1, of: ranked.length };
    }
    return ranked[0] ? { kind: 'top' as const, name: ranked[0].name, n: groupCount(ranked[0], age, sex) } : null;
  }, [scoped, age, sex, selected]);
  // NEET per district within the scope, for the card and the chart.
  const neetRows = useMemo(() => scoped.flatMap((d) => {
    const l = labour.get(d.id);
    return l && l.neet !== null
      ? [{
        id: d.id, name: d.name, province: d.province, neet: l.neet, earnings: l.earnings, bySex: d.neet ? { female: d.neet.female, male: d.neet.male } : null,
        // The youth unemployment rate (NISR) when there is one; otherwise the LFS rate for everyone 16+.
        ...(indicators.get(d.id)?.unemployment != null
          ? { unemployment: indicators.get(d.id)!.unemployment, unemploymentYouth: true }
          : { unemployment: l.unemployment, unemploymentYouth: false }),
      }]
      : [];
  }), [scoped, labour, indicators]);
  const lfsYear = [...labour.values()][0]?.year ?? null;
  const neetOpt = useMemo(() => neetRankOption(neetRows, selected, mode, lfsYear, sex), [neetRows, selected, mode, lfsYear, sex]);
  // NEET young women and men in the picked district, or across the districts on show.
  const neetSex = useMemo(() => {
    const ds = sel ? [sel] : scoped;
    const known = ds.filter((d) => d.neet);
    if (!known.length) return null;
    return { female: known.reduce((a, d) => a + d.neet!.female, 0), male: known.reduce((a, d) => a + d.neet!.male, 0) };
  }, [sel, scoped]);
  const neetSexBar = neetSex ? (
    <ShareBar label={`NEET youth: ${pct(neetSex.female, neetSex.female + neetSex.male)} female, ${pct(neetSex.male, neetSex.female + neetSex.male)} male`} parts={[
      { key: 'female', name: 'Female', value: neetSex.female, color: SEX_COLORS[mode].female },
      { key: 'male', name: 'Male', value: neetSex.male, color: SEX_COLORS[mode].male },
    ]} />
  ) : undefined;
  const NEET_NOTE = 'Youth not in employment, education or training. Rate from the 2025 Labour Force Survey district table; the female and male counts are interim figures from the youth district layer (the district rate applied to each sex), until survey figures by sex are published.';
  const byNeet = [...neetRows].sort((a, b) => b.neet - a.neet);
  const selNeet = sel ? labour.get(sel.id)?.neet ?? null : null;
  const selRank = sel ? neetRank(sel.id, labour, districts.map((d) => d.id)) : null;

  // Youth by labour force status per district, estimated from the NISR youth rates and the district's youth:
  // labour force = participation × youth, unemployed = unemployment rate × labour force, the rest employed.
  const statusByDistrict = useMemo(() => new Map(districts.flatMap((d) => {
    const r = indicators.get(d.id);
    if (!r || r.participation === null || r.unemployment === null || !d.total) return [];
    const force = (r.participation / 100) * d.total;
    const unemployed = (r.unemployment / 100) * force;
    return [[d.id, { employed: force - unemployed, unemployed, outside: d.total - force, force }]];
  })), [districts, indicators]);
  // Per province: unemployed youth (NISR rates) and NEET youth (LFS rate × youth), with the rates they give.
  const byProvince = useMemo(() => {
    const out = new Map<string, { unemployed: number; force: number; neet: number; neetBase: number }>();
    for (const d of districts) {
      const p = out.get(d.province) ?? { unemployed: 0, force: 0, neet: 0, neetBase: 0 };
      const s = statusByDistrict.get(d.id);
      if (s) { p.unemployed += s.unemployed; p.force += s.force; }
      const n = labour.get(d.id)?.neet;
      if (n !== null && n !== undefined && d.total) { p.neet += (n / 100) * d.total; p.neetBase += d.total; }
      out.set(d.province, p);
    }
    return [...out].map(([name, v]) => ({ name, ...v })).sort((a, b) => a.name.localeCompare(b.name));
  }, [districts, statusByDistrict, labour]);
  // The chosen place (a district, or a province) for the topic tabs' cards; null for all of Rwanda.
  const scopeName = sel ? sel.name : province !== 'all' ? province : null;
  const scopeStatus = useMemo<ScopeStatus | null>(() => {
    if (!scopeName) return null;
    const known = (sel ? [sel] : scoped).map((d) => statusByDistrict.get(d.id)).filter((s) => !!s);
    if (!known.length) return null;
    return known.reduce((a, s) => ({ employed: a.employed + s.employed, unemployed: a.unemployed + s.unemployed, outside: a.outside + s.outside }),
      { employed: 0, unemployed: 0, outside: 0 });
  }, [scopeName, sel, scoped, statusByDistrict]);
  const scopeNeet = useMemo<ScopeNeet | null>(() => {
    if (!scopeName) return null;
    const ds = (sel ? [sel] : scoped).filter((d) => labour.get(d.id)?.neet != null && d.total);
    if (!ds.length) return null;
    const youth = ds.reduce((a, d) => a + d.total, 0);
    const neetYouth = ds.reduce((a, d) => a + (labour.get(d.id)!.neet! / 100) * d.total, 0);
    return { rate: (neetYouth / youth) * 100, districts: ds.length, female: neetSex?.female ?? null, male: neetSex?.male ?? null };
  }, [scopeName, sel, scoped, labour, neetSex]);
  const statusOpt = useMemo(() => districtStatusOption(
    scoped.flatMap((d) => { const s = statusByDistrict.get(d.id); return s ? [{ id: d.id, name: d.name, province: d.province, ...s }] : []; }),
    selected, mode,
  ), [scoped, statusByDistrict, selected, mode]);
  const statusRows = scoped.filter((d) => statusByDistrict.has(d.id)).length;
  const unempProvOpt = useMemo(() => {
    const rows = byProvince.filter((p) => p.force > 0).map((p) => ({ name: p.name, count: p.unemployed, base: p.force }));
    const u = rows.reduce((a, r) => a + r.count, 0);
    const f = rows.reduce((a, r) => a + r.base, 0);
    return rows.length ? provinceRateOption(rows, mode, province, {
      centreText: f ? `${((u / f) * 100).toFixed(1)}%` : '—', centreSub: 'unemployment',
      countLabel: 'unemployed youth (est.)', rateLabel: 'Youth unemployment rate', baseLabel: 'Youth in the labour force (est.)',
    }) : null;
  }, [byProvince, mode, province]);
  const neetProvOpt = useMemo(() => {
    const rows = byProvince.filter((p) => p.neetBase > 0).map((p) => ({ name: p.name, count: p.neet, base: p.neetBase }));
    const n = rows.reduce((a, r) => a + r.count, 0);
    const b = rows.reduce((a, r) => a + r.base, 0);
    return rows.length ? provinceRateOption(rows, mode, province, {
      centreText: b ? `${((n / b) * 100).toFixed(1)}%` : '—', centreSub: 'NEET rate',
      countLabel: 'NEET youth (est.)', rateLabel: 'Average NEET rate', baseLabel: 'Youth (16–30)',
    }) : null;
  }, [byProvince, mode, province]);

  // District indicators: LFS 2025 labour figures, NEET against population, and mapped opportunities per youth.
  // Employment and unemployment only (participation and median pay were dropped at the Ministry's request).
  const [labourChoice, setLabourMeasure] = useState<'employment' | 'unemployment'>('employment');
  // Youth rates (NISR) when that table loaded; without it only the LFS unemployment rate (ages 16+) is known.
  const labourMeasure = hasYouthRates ? labourChoice : 'unemployment';
  const youthMeasure = hasYouthRates;
  const labourOpt = useMemo(() => {
    const pick = (id: string) => (hasYouthRates ? indicators.get(id)?.[labourMeasure] ?? null : labour.get(id)?.unemployment ?? null);
    const rows = scoped.flatMap((d) => {
      const v = pick(d.id);
      const s = statusByDistrict.get(d.id);
      return v === null ? [] : [{
        id: d.id, name: d.name, province: d.province, value: v,
        extra: s ? [[labourMeasure === 'employment' ? 'Employed youth (est.)' : 'Unemployed youth (est.)', fmt(Math.round(labourMeasure === 'employment' ? s.employed : s.unemployed))]] as [string, string][] : undefined,
      }];
    });
    return {
      count: rows.length,
      option: rankOption(rows, selected, mode, {
        name: labourMeasure === 'unemployment' ? 'Unemployment rate' : 'Employment-to-population',
        color: labourMeasure === 'unemployment' ? NEET_COLOR[mode] : '#2563eb',
        show: (v) => `${v.toFixed(1)}%`,
        axis: (v) => `${v}%`,
        footnote: youthMeasure ? 'youth, 2025 (NISR)' : `LFS ${lfsYear ?? ''}, ages 16+`,
      }),
    };
  }, [scoped, labour, indicators, hasYouthRates, youthMeasure, labourMeasure, selected, mode, lfsYear, statusByDistrict]);

  // Highest level of education completed per district (NISR).
  const eduOpt = useMemo(() => educationOption(
    scoped.flatMap((d) => {
      const e = indicators.get(d.id)?.education;
      return e && e.total ? [{ id: d.id, name: d.name, province: d.province, counts: EDUCATION_LEVELS.map((l) => e[l.key]), total: e.total }] : [];
    }),
    EDUCATION_LEVELS.map((l) => l.label), selected, mode,
  ), [scoped, indicators, selected, mode]);
  const eduRows = scoped.filter((d) => indicators.get(d.id)?.education.total).length;
  // Education completed in the picked district, or across the districts on show.
  const eduMix = useMemo(() => {
    const counts = EDUCATION_LEVELS.map(() => 0);
    for (const d of sel ? [sel] : scoped) {
      const e = indicators.get(d.id)?.education;
      if (e) EDUCATION_LEVELS.forEach((l, i) => (counts[i] += e[l.key]));
    }
    return counts.some((n) => n > 0) ? counts : null;
  }, [sel, scoped, indicators]);
  const eduMixOpt = useMemo(() => (eduMix ? educationMixOption(eduMix, EDUCATION_LEVELS.map((l) => l.label), mode) : {}), [eduMix, mode]);
  const { stats: layerStats } = useLayerStats();
  const opps = useMemo(() => opportunitiesByDistrict(layerStats), [layerStats]);

  const rankOpt = useMemo(() => districtRankOption(scoped, selected, mode, age, sex), [scoped, selected, mode, age, sex]);
  // The age group and sex picked above the map: they apply to the map, the cards and every population chart.
  const filtered = age !== 'all' || sex !== 'all';
  const group = groupLabel(age, sex);
  const groupHere = summary ? (sel ? groupCount(sel, age, sex) : scoped.reduce((a, d) => a + groupCount(d, age, sex), 0)) : 0;
  // Young women and men in the picked district (or the districts on show), for the age group picked above the map.
  const bySex = useMemo(() => {
    const ds = sel ? [sel] : scoped;
    const female = ds.reduce((a, d) => a + groupCount(d, age, 'female'), 0);
    const male = ds.reduce((a, d) => a + groupCount(d, age, 'male'), 0);
    return { female, male, both: female + male };
  }, [sel, scoped, age]);
  const ageTag = age === 'all' ? '' : ` · ${AGE_GROUPS[age]}`;
  // The age group and sex picked above the map reach every chart of the population: the province donut counts that
  // group, the age donut splits that sex, and the comparison charts fade what was not picked.
  const groupCaption = `${sexNoun(sex)}${ageTag}`;
  const provOpt = useMemo(
    () => (districts.length ? provinceOption(provinceGroups(districts, age, sex), mode, province, groupCaption) : {}),
    [districts, age, sex, mode, province, groupCaption],
  );
  const ageOpt = useMemo(
    () => (summary ? ageOption(sex === 'all' ? summary.byAge : summary.sexByAge[sex], mode, age, sexNoun(sex)) : {}),
    [summary, mode, age, sex],
  );
  const sexOpt = useMemo(() => (summary ? ageSexOption(summary.sexByAge, mode, age, sex) : {}), [summary, mode, age, sex]);
  const mixOpt = useMemo(() => ageMixOption(scoped, selected, mode, showAllMix, age, sex), [scoped, selected, mode, showAllMix, age, sex]);
  const sexTag = sex === 'female' ? ' · young women' : sex === 'male' ? ' · young men' : '';

  const pickByName = (name: string) => {
    const d = districts.find((x) => x.name === name);
    if (d) select(d.id === selected ? null : d.id);
  };

  const scopeLabel = sel ? sel.name : province === 'all' ? 'Rwanda' : province;
  // Province, district, age group and sex back to everything (what the map shades by stays as chosen).
  const anyFilter = province !== 'all' || !!selected || age !== 'all' || sex !== 'all';
  const clearFilters = () => {
    setProvince('all');
    select(null);
    setAge('all');
    setSex('all');
  };
  const activeFilters = [
    sel ? sel.name : province !== 'all' ? province : null,
    age !== 'all' ? AGE_GROUPS[age] : null,
    sex === 'female' ? 'Female' : sex === 'male' ? 'Male' : null,
  ].filter((f): f is string => !!f);

  // Topic tabs: the population (this page's map and charts) and the national statistics behind MOYA HUB.
  const [tab, setTab] = useYouthTab();
  const stats = useYouthStats();
  const failedTabs = stats.failed.filter((k): k is 'economy' | 'education' | 'ict' | 'labour' | 'neet' => k !== 'population');
  const provinceTag = province === 'all' ? '' : ` · ${province}`;

  // District maps, one per topic tab: the same district map, shaded by the topic's own figure.
  const [eduMetric, setEduMetric] = useState<'upper' | 'none' | 'university'>('upper');
  const mapBase = { districts, selected, province, onSelect: select, mode, labour, indicators } as const;
  const labourMeasureName = labourMeasure === 'unemployment' ? 'Youth unemployment rate' : 'Youth employment-to-population';
  const customMaps = useMemo(() => {
    const byDistrict = (f: (d: (typeof districts)[number]) => number | null | undefined) =>
      new Map(districts.flatMap((d) => { const v = f(d); return v === null || v === undefined || !Number.isFinite(v) ? [] : [[d.id, v] as [string, number]]; }));
    const eduShare = (id: string) => {
      const e = indicators.get(id)?.education;
      if (!e?.total) return null;
      const n = eduMetric === 'upper' ? e.upper + e.university : eduMetric === 'none' ? e.none : e.university;
      return (n / e.total) * 100;
    };
    const ict = stats.ict?.byProvince ?? [];
    return {
      economy: {
        values: byDistrict((d) => perThousand(opps.get(d.id) ?? 0, d.total)),
        title: 'Mapped opportunities per 1,000 youth', label: 'Per 1,000 youth', kind: 'dec1', ramp: RAMPS.violet,
        note: 'from the Economic Opportunity page',
      },
      education: {
        values: byDistrict((d) => eduShare(d.id)),
        title: eduMetric === 'upper' ? 'Completed upper secondary or more' : eduMetric === 'none' ? 'Completed no level of education' : 'Completed university',
        label: eduMetric === 'upper' ? 'Upper secondary or more' : eduMetric === 'none' ? 'No education completed' : 'University completed',
        kind: 'pct', ramp: eduMetric === 'none' ? RAMPS.amber : RAMPS.teal, note: 'NISR district table',
      },
      ict: {
        values: byDistrict((d) => ict.find((p) => p.province === shortProvince(d.province))?.now ?? null),
        title: `Youth computer literacy ${stats.ict?.national.year ?? ''}`, label: 'Computer literacy (province)', kind: 'pct', ramp: RAMPS.cyan,
        note: 'province figures: every district shows its province',
      },
      labour: {
        values: byDistrict((d) => (hasYouthRates ? indicators.get(d.id)?.[labourMeasure] : labour.get(d.id)?.unemployment)),
        title: `${labourMeasureName} per district`, label: labourMeasureName,
        kind: 'pct',
        ramp: labourMeasure === 'unemployment' ? RAMPS.amber : RAMPS.blue,
        note: youthMeasure ? 'youth, NISR 2025' : `LFS ${lfsYear ?? ''}, ages 16+`,
      },
    } satisfies Record<string, CustomMetric>;
  }, [districts, opps, indicators, eduMetric, stats.ict, labour, labourMeasure, labourMeasureName, hasYouthRates, youthMeasure, lfsYear]);

  const tabMap = (hint: string, controls: React.ReactNode, map: React.ReactNode) => (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">{hint}</p>
        {controls}
      </div>
      <div className="flex-1">{map}</div>
    </>
  );
  const labourControl = (
    hasYouthRates ? (
      <Segmented label="Labour measure" value={labourMeasure} onChange={setLabourMeasure}
        options={[{ value: 'employment', label: 'Employment' }, { value: 'unemployment', label: 'Unemployment' }]} />
    ) : null
  );
  const neetMap = !labourFailed ? tabMap('Districts shaded by youth NEET (LFS 2025). Click a district to filter.',
    <Segmented label="NEET by sex" value={sex} onChange={setSex}
      options={[{ value: 'all', label: 'Rate (both)' }, { value: 'female', label: 'Young women' }, { value: 'male', label: 'Young men' }]} />,
    <YouthMap {...mapBase} metric="neet" sex={sex} />) : undefined;
  const labourMap = !labourFailed || hasYouthRates
    ? tabMap(hasYouthRates ? 'Districts shaded by youth employment or unemployment (NISR 2025). Click a district to filter.' : 'Districts shaded by the unemployment rate (LFS, ages 16+). Click a district to filter.', labourControl, <YouthMap {...mapBase} custom={customMaps.labour} />)
    : undefined;
  const educationMap = eduRows > 0 || nisrLoading ? tabMap('Districts shaded by education completed (NISR). Click a district to filter.',
    <Segmented label="Education level" value={eduMetric} onChange={setEduMetric}
      options={[{ value: 'upper', label: 'Upper secondary +' }, { value: 'university', label: 'University' }, { value: 'none', label: 'No education' }]} />,
    <YouthMap {...mapBase} custom={customMaps.education} />) : undefined;
  const economyMap = tabMap('Districts shaded by opportunities mapped per 1,000 youth. Mapping is uneven: a light district may have few records, not few opportunities.', null,
    <YouthMap {...mapBase} custom={customMaps.economy} />);
  const ictMap = stats.ict?.byProvince.length ? tabMap('Computer literacy is published per province: each district shows its province figure.', null,
    <YouthMap {...mapBase} custom={customMaps.ict} />) : undefined;

  // District charts, each shown at the end of its topic's tab.
  const neetCard = !labourFailed ? (
    <ChartCard className="lg:col-span-2" title={sex === 'female' ? 'NEET young women per district' : sex === 'male' ? 'NEET young men per district' : 'Youth NEET rate per district'}
      subtitle={`Not in employment, education or training · LFS ${lfsYear ?? ''}${provinceTag} · click a bar to filter`}
      loading={loading || labourLoading}>
      <EChart option={neetOpt} height={Math.max(220, neetRows.length * 22 + 16)} label="Youth NEET per district" onClick={pickByName} />
    </ChartCard>
  ) : undefined;
  const labourCard = !labourFailed || hasYouthRates ? (
    <ChartCard className="lg:col-span-2" title={labourMeasure === 'employment' ? 'Youth employment per district' : youthMeasure ? 'Youth unemployment per district' : 'Unemployment per district'}
      subtitle={`${youthMeasure ? (labourMeasure === 'employment' ? 'Share of youth in work (employment-to-population) · NISR 2025' : 'Share of the youth labour force without work · NISR 2025') : `LFS ${lfsYear ?? ''} · everyone aged 16+, not only youth`}${provinceTag} · click a bar to filter`}
      loading={loading || labourLoading || nisrLoading}
      action={labourControl}>
      {labourOpt.count ? (
        <EChart option={labourOpt.option} height={Math.max(220, labourOpt.count * 22 + 16)} label="Labour market indicator per district" onClick={pickByName} />
      ) : (
        <p className="py-6 text-center text-sm text-muted">No labour figures for these districts.</p>
      )}
    </ChartCard>
  ) : undefined;
  const statusCard = nisrLoading || statusRows > 0 ? (
    <ChartCard className="lg:col-span-2" title="Employment status per district"
      subtitle={`Youth employed, unemployed and outside the labour force · estimated from the NISR 2025 district rates and each district's youth${provinceTag} · click to filter`}
      loading={loading || nisrLoading}>
      <EChart option={statusOpt} height={Math.max(240, statusRows * 22 + 40)} label="Youth by employment status per district" onClick={pickByName} />
    </ChartCard>
  ) : undefined;
  const unempProvCard = unempProvOpt ? (
    <ChartCard title="Unemployment per province" subtitle={`Youth unemployment rate · slices: unemployed youth (est.), NISR 2025${province === 'all' ? '' : ` · ${province} highlighted`}`} loading={loading || nisrLoading}>
      <EChart option={unempProvOpt} height={210} label="Youth unemployment rate per province" />
    </ChartCard>
  ) : undefined;
  const neetProvCard = neetProvOpt ? (
    <ChartCard title="Average NEET rate per province" subtitle={`Youth-weighted average of the district rates, LFS ${lfsYear ?? ''} · slices: NEET youth (est.)${province === 'all' ? '' : ` · ${province} highlighted`}`} loading={loading || labourLoading}>
      <EChart option={neetProvOpt} height={210} label="Average youth NEET rate per province" />
    </ChartCard>
  ) : undefined;
  const eduLevelCard = nisrLoading || eduMix ? (
    <ChartCard title="Youth per education level" subtitle={`${scopeLabel} · highest level completed (NISR 2025)`} loading={loading || nisrLoading}>
      <EChart option={eduMixOpt} height={210} label={`People by highest level of education completed, ${scopeLabel}`} />
    </ChartCard>
  ) : undefined;
  const eduCard = nisrLoading || eduRows > 0 ? (
    <ChartCard className="lg:col-span-2" title="Education completed, by district"
      subtitle={`Highest level completed, share of the people the NISR table counts · ranked by upper secondary or more${provinceTag} · click to filter`}
      loading={loading || nisrLoading}>
      <EChart option={eduOpt} height={Math.max(240, eduRows * 22 + 40)} label="Highest level of education completed per district" onClick={pickByName} />
    </ChartCard>
  ) : undefined;

  if (error) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200" role="alert">
        <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">Youth data could not be loaded.</p>
          <p className="mt-0.5 opacity-80">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">Youth Demographics</h1>
          <p className="mt-0.5 text-[13px] text-muted sm:text-sm">Where Rwanda's young people (16–30) live, by district, age and sex.</p>
        </div>
        <div ref={controlsRef} className="flex w-full items-center gap-2 sm:w-auto">
          <label className="sr-only" htmlFor="province">Province</label>
          <select id="province" value={province} onChange={(e) => { setProvince(e.target.value); select(null); }}
            className="min-w-0 flex-1 rounded-lg border border-line bg-card px-3 py-2 text-base text-ink shadow-card sm:text-sm outline-none focus:border-accent sm:flex-none sm:py-1.5">
            <option value="all">All provinces</option>
            {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <label className="sr-only" htmlFor="district">District</label>
          <select id="district" value={selected ?? ''} onChange={(e) => select(e.target.value || null)}
            className="min-w-0 flex-1 rounded-lg border border-line bg-card px-3 py-2 text-base text-ink shadow-card sm:text-sm outline-none focus:border-accent sm:flex-none sm:py-1.5">
            <option value="">All districts</option>
            {[...scoped].sort((a, b) => a.name.localeCompare(b.name)).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button type="button" onClick={clearFilters} disabled={!anyFilter} title="Clear the province, district, age and sex filters"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 text-sm font-medium text-ink2 shadow-card outline-none hover:border-accent hover:text-accent focus-visible:border-accent disabled:cursor-default disabled:opacity-50 disabled:hover:border-line disabled:hover:text-ink2 sm:py-1.5">
            <FilterX size={15} aria-hidden /><span className="max-sm:sr-only">Clear filters</span>
          </button>
        </div>
      </div>

      <YouthTabs tab={tab} onTab={setTab} failed={failedTabs} />

      {tab === 'economy' && <EconomyTab economy={stats.economy} mode={mode} province={province} loading={stats.loading} failed={stats.failed.includes('economy')} map={economyMap} scope={scopeName} />}
      {tab === 'education' && <EducationTab education={stats.education} mode={mode} province={province} loading={stats.loading} failed={stats.failed.includes('education')} districtChart={eduCard} map={educationMap} lead={eduLevelCard} scope={scopeName} />}
      {tab === 'ict' && <IctTab ict={stats.ict} mode={mode} province={province} loading={stats.loading} failed={stats.failed.includes('ict')} map={ictMap} scope={scopeName} />}
      {tab === 'labour' && <LabourTab labour={stats.labour} mode={mode} province={province} loading={stats.loading} failed={stats.failed.includes('labour')} districtChart={<>{labourCard}{statusCard}</>} map={labourMap} lead={unempProvCard} scope={scopeName} scopeStatus={scopeStatus} />}
      {tab === 'neet' && <NeetTab neet={stats.neet} mode={mode} province={province} loading={stats.loading} failed={stats.failed.includes('neet')} districtChart={neetCard} map={neetMap} lead={neetProvCard} scope={scopeName} scopeNeet={scopeNeet} />}
      {tab === 'centres' && <CentresTab mode={mode} province={province} district={sel} districts={districts} onSelectDistrict={select} />}

      {tab === 'population' && (<>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {filtered ? (
          <KpiCard accent loading={loading} label={`${group} · ${scopeLabel}`} value={summary ? fmt(groupHere) : ''}
            sub={summary ? `${pct(groupHere, summary.total)} of ${fmt(summary.total)} youth (16–30)` : ''} />
        ) : (
          <KpiCard accent loading={loading} label={`Youth 16–30 · ${scopeLabel}`} value={summary ? fmt(summary.total) : ''}
            sub={summary && national && (sel || province !== 'all') ? `${pct(summary.total, national.total)} of national youth` : 'All 30 districts'} />
        )}
        <KpiCard loading={loading} label={`Female${ageTag} · ${scopeLabel}`} value={summary ? pct(bySex.female, bySex.both) : ''}
          sub={summary ? `${fmt(bySex.female)} young women${age === 'all' ? '' : ` aged ${AGE_GROUPS[age]}`}` : ''} />
        <KpiCard loading={loading} label={`Male${ageTag} · ${scopeLabel}`} value={summary ? pct(bySex.male, bySex.both) : ''}
          sub={summary ? `${fmt(bySex.male)} young men${age === 'all' ? '' : ` aged ${AGE_GROUPS[age]}`}` : ''} />
        {labourFailed ? (
          <KpiCard loading={loading} label="Largest district" value={summary?.largest.name ?? ''} sub={summary ? `${compact(summary.largest.total)} youth` : ''} />
        ) : sel ? (
          <KpiCard loading={loading || labourLoading} label={`Youth NEET · ${sel.name}`} value={selNeet !== null ? `${selNeet.toFixed(1)}%` : '—'}
            sub={neetSex
              ? `${fmt(neetSex.female)} female · ${fmt(neetSex.male)} male${selRank ? ` · ${ordinal(selRank)} highest rate` : ''}`
              : selRank ? `${ordinal(selRank)} highest of ${districts.length} districts · LFS ${lfsYear ?? ''}` : 'No figure for this district'}
            footer={neetSexBar} title={NEET_NOTE} />
        ) : (
          <KpiCard loading={loading || labourLoading} label={`NEET youth · ${province === 'all' ? 'Rwanda' : province}`}
            value={neetSex ? fmt(neetSex.female + neetSex.male) : byNeet[0] ? `${byNeet[0].neet.toFixed(1)}%` : '—'}
            sub={neetSex
              ? `${fmt(neetSex.female)} female · ${fmt(neetSex.male)} male`
              : byNeet.length ? `Highest: ${byNeet[0].name} · lowest: ${byNeet[byNeet.length - 1].name} ${byNeet[byNeet.length - 1].neet.toFixed(1)}%` : ''}
            footer={neetSexBar} title={NEET_NOTE} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)]">
          <div className="flex h-full min-h-[380px] flex-col gap-2 sm:min-h-[460px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">Click a district to filter every chart.</p>
            </div>
              <div className="flex flex-wrap items-center gap-2">
                <Segmented label="Age group" value={String(age)} onChange={(v) => setAge(v === 'all' ? 'all' : (Number(v) as 0 | 1 | 2))}
                  options={[{ value: 'all', label: 'All ages' }, ...AGE_GROUPS.map((g, i) => ({ value: String(i), label: g }))]} />
                <Segmented label="Sex" value={sex} onChange={setSex}
                  options={[{ value: 'all', label: 'Both' }, { value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }]} />
                {groupNote && (
                  <p className="text-xs text-muted">
                    {groupNote.kind === 'picked' ? (
                      <>
                        {groupLabel(age, sex)} in <b className="text-ink">{groupNote.name}</b>: {fmt(groupNote.n)} ({groupNote.share} of its youth)
                        {' · '}{ordinal(groupNote.rank)} of {groupNote.of} districts{province === 'all' ? '' : ` in ${province}`}
                      </>
                    ) : (
                      <>Most {groupLabel(age, sex).replace(/^Youth/, 'youth').replace(/^Young/, 'young')}: <b className="text-ink">{groupNote.name}</b> ({fmt(groupNote.n)})</>
                    )}
                  </p>
                )}
              </div>
            <div className="flex-1">
              <YouthMap districts={districts} selected={selected} province={province} onSelect={select} mode={mode} metric="youth" labour={labour} age={age} sex={sex} indicators={indicators} />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <ChartCard title={filtered ? `${group} by province` : 'Youth by province'}
              subtitle={province === 'all' ? 'National' : `National · ${province} share`} loading={loading}>
              <EChart option={provOpt} height={190} label={`${group} by province`} />
            </ChartCard>
            <ChartCard title={sex === 'female' ? 'Young women by age group' : sex === 'male' ? 'Young men by age group' : 'Youth by age group'}
              subtitle={`${scopeLabel}${age === 'all' ? '' : ` · ${AGE_GROUPS[age]} highlighted`}`} loading={loading}>
              <EChart option={ageOpt} height={190} label={`${sexNoun(sex)} by age group, ${scopeLabel}`} />
            </ChartCard>
          </div>

          <ChartCard title="Age group by sex" subtitle={`${scopeLabel}${filtered ? ` · ${group} highlighted` : ''}`} loading={loading}>
            <EChart option={sexOpt} height={240} label={`Youth by age group and sex, ${scopeLabel}`} />
          </ChartCard>

          {(nisrLoading || eduMix) && (
            <ChartCard title="Education level" subtitle={`${scopeLabel} · highest level completed (NISR 2025)`} loading={loading || nisrLoading}
              action={<span title="People by the highest level of education they completed, from the NISR district table. The table has no age or sex breakdown, so the age and sex filters do not apply here." className="text-muted"><Info size={15} aria-hidden /></span>}>
              {filtered && (
                <p className="mb-1 flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-[12px] text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden />
                  NISR publishes education by district only, not by {age !== 'all' && sex !== 'all' ? 'age group or sex' : age !== 'all' ? 'age group' : 'sex'}: this shows everyone in {scopeLabel}, not only {group.toLowerCase()}.
                </p>
              )}
              <EChart option={eduMixOpt} height={210} label={`Highest level of education completed, ${scopeLabel}`} />
            </ChartCard>
          )}

          <ChartCard title={filtered ? `${group} per district` : 'Youth per district'}
            subtitle={`${province === 'all' ? 'All 30 districts' : province} · click a bar to filter`} loading={loading}>
            <EChart option={rankOpt} height={Math.max(220, scoped.length * 22 + 16)} label={`${group} per district`} onClick={pickByName} />
          </ChartCard>

          <ChartCard title={`Age mix per district${sexTag}`}
            subtitle={`${showAllMix ? 'All districts' : `Ten with the most ${age === 'all' ? sexNoun(sex) : `${sexNoun(sex)} aged ${AGE_GROUPS[age]}`}`}${province === 'all' ? '' : ` · ${province}`}`}
            loading={loading}
            action={
              <button type="button" onClick={() => setShowAllMix((s) => !s)} className="tap text-xs font-medium text-accent hover:text-accent-strong">
                {showAllMix ? 'Show top 10' : 'Show all'}
              </button>
            }>
            <EChart option={mixOpt} height={Math.max(240, (showAllMix ? scoped.length : 10) * 24 + 40)} label="Age group composition per district" onClick={pickByName} />
          </ChartCard>

        </div>
      </div>
      </>)}

      <FloatingClear filters={activeFilters} onClear={clearFilters} watch={controlsRef} />
    </div>
  );
}
