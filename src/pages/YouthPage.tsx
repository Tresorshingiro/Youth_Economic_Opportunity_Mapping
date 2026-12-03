import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, FilterX } from 'lucide-react';
import EChart from '../components/EChart';
import { ChartCard, KpiCard, ShareBar } from '../components/Cards';
import { rankOption } from '../charts/districtCharts';
import { opportunitiesByDistrict, perThousand } from '../data/districtIndicators';
import { useLayerStats } from '../hooks/useLayerStats';
import { NEET_COLOR, SEX_COLORS, ageMixOption, ageOption, ageSexOption, districtRankOption, educationOption, neetRankOption, provinceOption } from '../charts/youthCharts';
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
import YouthMap, { type YouthMetric } from '../maps/YouthMap';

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
  const [metric, setMetric] = useState<YouthMetric>('youth');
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

  // District indicators: LFS 2025 labour figures, NEET against population, and mapped opportunities per youth.
  const [labourMeasure, setLabourMeasure] = useState<'unemployment' | 'participation' | 'employment' | 'earnings'>('unemployment');
  // Rates for youth (NISR) when that table loaded; median pay is only known for everyone 16+ (LFS).
  const youthMeasure = labourMeasure !== 'earnings' && hasYouthRates;
  const labourOpt = useMemo(() => {
    const pick = (id: string) => (labourMeasure === 'earnings' ? labour.get(id)?.earnings ?? null
      : hasYouthRates ? indicators.get(id)?.[labourMeasure] ?? null
        : labourMeasure === 'employment' ? null : labour.get(id)?.[labourMeasure] ?? null);
    const rows = scoped.flatMap((d) => {
      const v = pick(d.id);
      return v === null ? [] : [{ id: d.id, name: d.name, province: d.province, value: v }];
    });
    const money = labourMeasure === 'earnings';
    return {
      count: rows.length,
      option: rankOption(rows, selected, mode, {
        name: money ? 'Median monthly pay' : labourMeasure === 'unemployment' ? 'Unemployment rate' : labourMeasure === 'employment' ? 'Employment-to-population' : 'Labour force participation',
        color: money ? '#16a34a' : labourMeasure === 'unemployment' ? NEET_COLOR[mode] : labourMeasure === 'employment' ? '#2563eb' : '#0891b2',
        show: money ? (v) => `${compact(v)} RWF` : (v) => `${v.toFixed(1)}%`,
        axis: money ? (v) => compact(v) : (v) => `${v}%`,
        footnote: youthMeasure ? 'youth, 2025 (NISR)' : `LFS ${lfsYear ?? ''}, ages 16+`,
      }),
    };
  }, [scoped, labour, indicators, hasYouthRates, youthMeasure, labourMeasure, selected, mode, lfsYear]);

  // Highest level of education completed per district (NISR).
  const eduOpt = useMemo(() => educationOption(
    scoped.flatMap((d) => {
      const e = indicators.get(d.id)?.education;
      return e && e.total ? [{ id: d.id, name: d.name, province: d.province, counts: EDUCATION_LEVELS.map((l) => e[l.key]), total: e.total }] : [];
    }),
    EDUCATION_LEVELS.map((l) => l.label), selected, mode,
  ), [scoped, indicators, selected, mode]);
  const eduRows = scoped.filter((d) => indicators.get(d.id)?.education.total).length;
  const { stats: layerStats, loading: oppsLoading } = useLayerStats();
  const opps = useMemo(() => opportunitiesByDistrict(layerStats), [layerStats]);
  const oppsOpt = useMemo(() => rankOption(
    scoped.map((d) => ({
      id: d.id, name: d.name, province: d.province,
      value: perThousand(opps.get(d.id) ?? 0, d.total) ?? 0,
      extra: [['Mapped opportunities', fmt(opps.get(d.id) ?? 0)], ['Youth (16–30)', fmt(d.total)]] as [string, string][],
    })),
    selected, mode,
    { name: 'Per 1,000 youth', color: '#7c3aed', show: (v) => v.toFixed(1), footnote: 'mapped opportunities' },
  ), [scoped, opps, selected, mode]);
  const basketPending = !layerStats.some((s) => s.key === 'food-basket');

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
        <div className="flex w-full items-center gap-2 sm:w-auto">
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

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)]">
          <div className="flex h-full min-h-[380px] flex-col gap-2 sm:min-h-[460px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted">Click a district to filter every chart.</p>
              {!labourFailed && (
                <Segmented label="Shade districts by" value={metric} onChange={setMetric}
                  options={[{ value: 'youth', label: 'Youth population' }, { value: 'neet', label: 'NEET rate' }]} />
              )}
            </div>
            {metric === 'neet' && (
              <div className="flex flex-wrap items-center gap-2">
                <Segmented label="NEET by sex" value={sex} onChange={setSex}
                  options={[{ value: 'all', label: 'Rate (both)' }, { value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }]} />
                {neetSex && (
                  <p className="text-xs text-muted">
                    NEET in {scopeLabel}: <b className="text-ink">{fmt(neetSex.female)}</b> young women · <b className="text-ink">{fmt(neetSex.male)}</b> young men
                  </p>
                )}
              </div>
            )}
            {metric === 'youth' && (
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
            )}
            <div className="flex-1">
              <YouthMap districts={districts} selected={selected} province={province} onSelect={select} mode={mode} metric={metric} labour={labour} age={age} sex={sex} indicators={indicators} />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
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

          <ChartCard title={filtered ? `${group} per district` : 'Youth per district'}
            subtitle={`${province === 'all' ? 'All 30 districts' : province} · click a bar to filter`} loading={loading}>
            <EChart option={rankOpt} height={Math.max(220, scoped.length * 22 + 16)} label={`${group} per district`} onClick={pickByName} />
          </ChartCard>

          {!labourFailed && (
            <ChartCard title={sex === 'female' ? 'NEET young women per district' : sex === 'male' ? 'NEET young men per district' : 'Youth NEET rate per district'}
              subtitle={`Not in employment, education or training · LFS ${lfsYear ?? ''}${province === 'all' ? '' : ` · ${province}`} · click a bar to filter`}
              loading={loading || labourLoading}>
              <EChart option={neetOpt} height={Math.max(220, neetRows.length * 22 + 16)} label="Youth NEET per district" onClick={pickByName} />
            </ChartCard>
          )}

          <ChartCard title={`Age mix per district${sexTag}`}
            subtitle={`${showAllMix ? 'All districts' : `Ten with the most ${age === 'all' ? sexNoun(sex) : `${sexNoun(sex)} aged ${AGE_GROUPS[age]}`}`}${province === 'all' ? '' : ` · ${province}`}`}
            loading={loading}
            action={
              <button type="button" onClick={() => setShowAllMix((s) => !s)} className="text-xs font-medium text-accent hover:text-accent-strong">
                {showAllMix ? 'Show top 10' : 'Show all'}
              </button>
            }>
            <EChart option={mixOpt} height={Math.max(240, (showAllMix ? scoped.length : 10) * 24 + 40)} label="Age group composition per district" onClick={pickByName} />
          </ChartCard>


        </div>
      </div>

      <section className="space-y-3 pt-2" aria-labelledby="district-indicators">
        <div>
          <h2 id="district-indicators" className="text-base font-semibold tracking-tight text-ink">District indicators</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            Youth labour and education figures (NISR, LFS {lfsYear ?? '2025'}) and the opportunities mapped on the Economic page · {province === 'all' ? 'all 30 districts' : province} · click a district to filter.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {(!labourFailed || hasYouthRates) && (
            <ChartCard title={youthMeasure ? 'Youth labour market' : 'Labour market'}
              subtitle={youthMeasure ? 'Youth, 2025 · NISR district table' : `LFS ${lfsYear ?? ''} · everyone aged 16+, not only youth`}
              loading={loading || labourLoading || nisrLoading}
              action={<Segmented label="Labour measure" value={labourMeasure} onChange={setLabourMeasure}
                options={[
                  { value: 'unemployment', label: 'Unemployment' },
                  { value: 'participation', label: 'Participation' },
                  ...(hasYouthRates ? [{ value: 'employment' as const, label: 'Employment' }] : []),
                  { value: 'earnings', label: 'Median pay' },
                ]} />}>
              {labourOpt.count ? (
                <EChart option={labourOpt.option} height={Math.max(220, labourOpt.count * 22 + 16)} label="Labour market indicator per district" onClick={pickByName} />
              ) : (
                <p className="py-6 text-center text-sm text-muted">No labour figures for these districts.</p>
              )}
            </ChartCard>
          )}

          <ChartCard title="Opportunities per 1,000 youth"
            subtitle={`Mapped on the Economic page${basketPending ? ' (food basket sites still loading)' : ''} · mapping is uneven, so a low figure can mean few records, not few opportunities`}
            loading={loading || oppsLoading}>
            <EChart option={oppsOpt} height={Math.max(220, scoped.length * 22 + 16)} label="Mapped opportunities per 1,000 youth per district" onClick={pickByName} />
          </ChartCard>

          {(nisrLoading || eduRows > 0) && (
            <ChartCard className="lg:col-span-2" title="Education completed"
              subtitle={`Highest level completed, share of the people the NISR table counts · ranked by upper secondary or more${province === 'all' ? '' : ` · ${province}`} · click to filter`}
              loading={loading || nisrLoading}>
              <EChart option={eduOpt} height={Math.max(240, eduRows * 22 + 40)} label="Highest level of education completed per district" onClick={pickByName} />
            </ChartCard>
          )}
        </div>
      </section>
    </div>
  );
}
