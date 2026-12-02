import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import EChart from '../components/EChart';
import { ChartCard, KpiCard } from '../components/Cards';
import NationalIndicators from '../components/NationalIndicators';
import { ageMixOption, ageOption, ageSexOption, districtRankOption, neetRankOption, provinceOption } from '../charts/youthCharts';
import Segmented from '../components/Segmented';
import { useDistrictLabour } from '../hooks/useDistrictLabour';
import { neetRank } from '../data/labour';
import { useDistricts } from '../hooks/useDistricts';
import { useDistrictSelection } from '../hooks/useDistrictSelection';
import { AGE_GROUPS, groupCount, groupLabel, provinceForSelection, summarize, type AgeFilter, type SexFilter } from '../data/youth';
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
    return l && l.neet !== null ? [{ id: d.id, name: d.name, province: d.province, neet: l.neet, unemployment: l.unemployment, earnings: l.earnings }] : [];
  }), [scoped, labour]);
  const lfsYear = [...labour.values()][0]?.year ?? null;
  const neetOpt = useMemo(() => neetRankOption(neetRows, selected, mode, lfsYear), [neetRows, selected, mode, lfsYear]);
  const byNeet = [...neetRows].sort((a, b) => b.neet - a.neet);
  const selNeet = sel ? labour.get(sel.id)?.neet ?? null : null;
  const selRank = sel ? neetRank(sel.id, labour, districts.map((d) => d.id)) : null;

  const rankOpt = useMemo(() => districtRankOption(scoped, selected, mode, age, sex), [scoped, selected, mode, age, sex]);
  // The age group and sex picked above the map: they apply to the map, the district ranking and the first card.
  const filtered = age !== 'all' || sex !== 'all';
  const group = groupLabel(age, sex);
  const groupHere = summary ? (sel ? groupCount(sel, age, sex) : scoped.reduce((a, d) => a + groupCount(d, age, sex), 0)) : 0;
  const provOpt = useMemo(() => (national ? provinceOption(national.byProvince, mode, province) : {}), [national, mode, province]);
  const ageOpt = useMemo(() => (summary ? ageOption(summary.byAge, mode) : {}), [summary, mode]);
  const sexOpt = useMemo(() => (summary ? ageSexOption(summary.sexByAge, mode) : {}), [summary, mode]);
  const mixOpt = useMemo(() => ageMixOption(scoped, selected, mode, showAllMix), [scoped, selected, mode, showAllMix]);

  const pickByName = (name: string) => {
    const d = districts.find((x) => x.name === name);
    if (d) select(d.id === selected ? null : d.id);
  };

  const scopeLabel = sel ? sel.name : province === 'all' ? 'Rwanda' : province;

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
        <KpiCard loading={loading} label="Female" value={summary ? pct(summary.female, summary.total) : ''} sub={summary ? `${fmt(summary.female)} young women` : ''} />
        <KpiCard loading={loading} label="Male" value={summary ? pct(summary.male, summary.total) : ''} sub={summary ? `${fmt(summary.male)} young men` : ''} />
        {labourFailed ? (
          <KpiCard loading={loading} label="Largest district" value={summary?.largest.name ?? ''} sub={summary ? `${compact(summary.largest.total)} youth` : ''} />
        ) : sel ? (
          <KpiCard loading={loading || labourLoading} label={`Youth NEET · ${sel.name}`} value={selNeet !== null ? `${selNeet.toFixed(1)}%` : '—'}
            sub={selRank ? `${ordinal(selRank)} highest of ${districts.length} districts · LFS ${lfsYear ?? ''}` : 'No figure for this district'}
            title="Youth not in employment, education or training, from the 2025 Labour Force Survey district table. It has no split by sex; the national female/male split is under National youth indicators." />
        ) : (
          <KpiCard loading={loading || labourLoading} label={`Youth NEET · ${province === 'all' ? 'by district' : province}`}
            value={byNeet[0] ? `${byNeet[0].neet.toFixed(1)}%` : '—'}
            sub={byNeet.length ? `Highest: ${byNeet[0].name} · lowest: ${byNeet[byNeet.length - 1].name} ${byNeet[byNeet.length - 1].neet.toFixed(1)}%` : ''}
            title="Youth not in employment, education or training, from the 2025 Labour Force Survey district table. It has no split by sex; the national female/male split is under National youth indicators." />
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
              <YouthMap districts={districts} selected={selected} province={province} onSelect={select} mode={mode} metric={metric} labour={labour} age={age} sex={sex} />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <ChartCard title={filtered ? `${group} per district` : 'Youth per district'}
            subtitle={`${province === 'all' ? 'All 30 districts' : province} · click a bar to filter`} loading={loading}>
            <EChart option={rankOpt} height={Math.max(220, scoped.length * 22 + 16)} label={`${group} per district`} onClick={pickByName} />
          </ChartCard>

          {!labourFailed && (
            <ChartCard title="Youth NEET rate per district"
              subtitle={`Not in employment, education or training · LFS ${lfsYear ?? ''}${province === 'all' ? '' : ` · ${province}`} · click a bar to filter`}
              loading={loading || labourLoading}>
              <EChart option={neetOpt} height={Math.max(220, neetRows.length * 22 + 16)} label="Youth NEET rate per district" onClick={pickByName} />
            </ChartCard>
          )}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <ChartCard title="Youth by province" subtitle={province === 'all' ? 'National' : `National · ${province} share`} loading={loading}>
              <EChart option={provOpt} height={190} label="Youth population by province" />
            </ChartCard>
            <ChartCard title="Youth by age group" subtitle={scopeLabel} loading={loading}>
              <EChart option={ageOpt} height={190} label={`Youth by age group, ${scopeLabel}`} />
            </ChartCard>
          </div>

          <ChartCard title="Age group by sex" subtitle={scopeLabel} loading={loading}>
            <EChart option={sexOpt} height={240} label={`Youth by age group and sex, ${scopeLabel}`} />
          </ChartCard>

          <ChartCard title="Age mix per district" subtitle={showAllMix ? 'All districts' : 'Ten largest districts'} loading={loading}
            action={
              <button type="button" onClick={() => setShowAllMix((s) => !s)} className="text-xs font-medium text-accent hover:text-accent-strong">
                {showAllMix ? 'Show top 10' : 'Show all'}
              </button>
            }>
            <EChart option={mixOpt} height={Math.max(240, (showAllMix ? scoped.length : 10) * 24 + 40)} label="Age group composition per district" onClick={pickByName} />
          </ChartCard>


        </div>
      </div>

      <NationalIndicators province={province} mode={mode} />
    </div>
  );
}
