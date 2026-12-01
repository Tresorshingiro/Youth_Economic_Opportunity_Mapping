import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import EChart from '../components/EChart';
import Segmented from '../components/Segmented';
import { ChartCard, FilterPill, KpiCard, PendingCard } from '../components/Cards';
import { ageMixOption, ageOption, ageSexOption, districtRankOption, provinceOption } from '../charts/youthCharts';
import { useDistricts } from '../hooks/useDistricts';
import { useDistrictSelection } from '../hooks/useDistrictSelection';
import { provinceForSelection, summarize } from '../data/youth';
import { compact, fmt, pct } from '../lib/format';
import { useTheme } from '../theme';
import YouthMap, { type YouthMetric } from '../maps/YouthMap';

export default function YouthPage() {
  const { mode } = useTheme();
  const { districts, loading, error } = useDistricts();
  const [selected, select] = useDistrictSelection();
  const [metric, setMetric] = useState<YouthMetric>('total');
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

  const rankOpt = useMemo(() => districtRankOption(scoped, selected, mode), [scoped, selected, mode]);
  const provOpt = useMemo(() => (national ? provinceOption(national.byProvince, mode) : {}), [national, mode]);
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
          <p className="font-semibold">Youth data could not be loaded from GeoHub.</p>
          <p className="mt-0.5 opacity-80">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Youth Demographics</h1>
          <p className="mt-0.5 text-sm text-muted">Where Rwanda's young people (16–30) live, by district, age and sex.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sel && <FilterPill label={sel.name} onClear={() => select(null)} />}
          <label className="sr-only" htmlFor="province">Province</label>
          <select id="province" value={province} onChange={(e) => { setProvince(e.target.value); select(null); }}
            className="rounded-lg border border-line bg-card px-3 py-1.5 text-sm text-ink shadow-card outline-none focus:border-accent">
            <option value="all">All provinces</option>
            {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard accent loading={loading} label={`Youth 16–30 · ${scopeLabel}`} value={summary ? fmt(summary.total) : ''}
          sub={summary && national && (sel || province !== 'all') ? `${pct(summary.total, national.total)} of national youth` : 'All 30 districts'} />
        <KpiCard loading={loading} label="Female" value={summary ? pct(summary.female, summary.total) : ''} sub={summary ? `${fmt(summary.female)} young women` : ''} />
        <KpiCard loading={loading} label="Male" value={summary ? pct(summary.male, summary.total) : ''} sub={summary ? `${fmt(summary.male)} young men` : ''} />
        {sel && summary ? (
          <KpiCard loading={loading} label="Youth share of population" value={`${sel.youthPct.toFixed(1)}%`} sub={`${sel.province}`} />
        ) : (
          <KpiCard loading={loading} label="Largest district" value={summary?.largest.name ?? ''} sub={summary ? `${compact(summary.largest.total)} youth` : ''} />
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)]">
          <div className="flex h-full min-h-[460px] flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted">Click a district to filter every chart.</p>
              <Segmented label="Map metric" value={metric} onChange={setMetric}
                options={[{ value: 'total', label: 'Youth population' }, { value: 'youthPct', label: 'Youth share' }]} />
            </div>
            <div className="flex-1">
              <YouthMap districts={districts} metric={metric} selected={selected} province={province} onSelect={select} mode={mode} />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <ChartCard title="Youth per district" subtitle={province === 'all' ? 'All 30 districts · click a bar to filter' : `${province} · click a bar to filter`} loading={loading}>
            <EChart option={rankOpt} height={Math.max(220, scoped.length * 22 + 16)} label="Youth population per district" onClick={pickByName} />
          </ChartCard>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <ChartCard title="Youth by province" subtitle="National" loading={loading}>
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

          <div className="grid gap-4 md:grid-cols-2">
            <PendingCard title="Education & qualifications" indicator="Qualifications, vocational skills and professional experience of youth. No GeoHub layer yet." />
            <PendingCard title="Employment status" indicator="Employment, unemployment, underemployment and NEET rates. No GeoHub layer yet." />
          </div>
        </div>
      </div>
    </div>
  );
}
