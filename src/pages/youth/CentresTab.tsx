import { useEffect, useMemo, useState } from 'react';
import { HeartPulse, Info } from 'lucide-react';
import EChart from '../../components/EChart';
import { ChartCard, KpiCard, ShareBar } from '../../components/Cards';
import Segmented from '../../components/Segmented';
import { SEX_COLORS } from '../../charts/youthCharts';
import { THEME_COLORS, centresOption, monthsOption, programmeOption, themeDonutOption } from '../../charts/statsCharts';
import { shortProvince } from '../../data/stats';
import { reportingYears, summarizeCentres } from '../../data/youthCenters';
import type { District } from '../../data/youth';
import { useYouthCentres } from '../../hooks/useYouthStats';
import { compact, fmt, pct } from '../../lib/format';
import type { Mode } from '../../theme';
import CentresMap, { type CentrePoint } from '../../maps/CentresMap';

interface Props {
  mode: Mode;
  /** Province chosen above (full name) or 'all'. */
  province: string;
  /** The picked district, if any. */
  district: District | null;
  districts: District[];
  onSelectDistrict: (id: string | null) => void;
  /** Clears the province and district picked (the map's badge). */
  onClearArea?: () => void;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Youth centres: where they are and what their programmes reach, for the province or district picked above. */
export default function CentresTab({ mode, province, district, districts, onSelectDistrict, onClearArea }: Props) {
  const { data, loading, failed } = useYouthCentres(true);
  const years = useMemo(() => reportingYears(data?.activities ?? []), [data]);
  const [year, setYear] = useState<string | null>(null);
  // Default: the year with the most reports (the latest one may hold a single quarter so far).
  useEffect(() => {
    if (year === null && years.length) setYear([...years].sort((a, b) => b.rows - a.rows)[0].year);
  }, [years, year]);

  const centres = data?.centres ?? [];
  const inScope = useMemo(() => {
    if (district) return (c: { district: string }) => same(c.district, district.name);
    if (province !== 'all') return (c: { province: string }) => shortProvince(c.province) === shortProvince(province);
    return () => true;
  }, [district, province]);
  const scoped = useMemo(() => centres.filter(inScope), [centres, inScope]);
  const filtered = !!district || province !== 'all';
  const scopeLabel = district ? district.name : province !== 'all' ? province : 'Rwanda';

  const all = useMemo(() => summarizeCentres(data?.activities ?? [], centres, year, null), [data, centres, year]);
  const here = useMemo(() => (filtered ? summarizeCentres(data?.activities ?? [], centres, year, new Set(scoped.map((c) => c.id))) : all), [filtered, data, centres, year, scoped, all]);

  const points = useMemo<CentrePoint[]>(() => centres.map((c) => {
    const s = all.byCentre.find((x) => x.id === c.id);
    return { ...c, total: s?.total ?? 0, male: s?.male ?? 0, female: s?.female ?? 0, inScope: inScope(c) };
  }), [centres, all, inScope]);

  const themeOpt = useMemo(() => themeDonutOption(here, mode), [here, mode]);
  const progOpt = useMemo(() => programmeOption(here, mode), [here, mode]);
  const monthOpt = useMemo(() => monthsOption(here, mode), [here, mode]);
  // Only the centres in the picked province or district (all of them when nothing is picked).
  const centreOpt = useMemo(() => centresOption(here, mode, () => true), [here, mode]);

  const yearInfo = years.find((y) => y.year === year);
  const partial = yearInfo && yearInfo.quarters.length < 4 ? ` (${yearInfo.quarters.join(', ')} only)` : '';
  const skills = here.byTheme.find((t) => t.id === 'skills');
  const sexKnown = here.male + here.female;
  const pickDistrict = (name: string) => {
    const d = districts.find((x) => same(x.name, name));
    if (d) onSelectDistrict(d.id === district?.id ? null : d.id);
  };
  const h = here.health;

  if (failed) {
    return (
      <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
        The youth centres could not be loaded. Check that your portal account can open the Youth_Centers layer, then reload the page.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-start gap-1.5 text-[12px] text-muted">
          <Info size={13} className="mt-0.5 shrink-0" aria-hidden />
          <span>Monthly reports from the youth centres (Youth Centers Activities Monitoring). Figures are attendances, so one young person who comes back is counted each time.</span>
        </p>
        {years.length > 1 && (
          <Segmented label="Reporting year" value={year ?? ''} onChange={setYear}
            options={years.map((y) => ({ value: y.year, label: `${y.label}${y.quarters.length < 4 ? ` · ${y.quarters.join(',')}` : ''}` }))} />
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard accent loading={loading} label={`Youth centres · ${scopeLabel}`} value={fmt(scoped.length)}
          sub={filtered ? `of ${centres.length} centres · ${here.centresReporting} reporting in ${yearInfo?.label ?? ''}` : `${here.centresReporting} sent reports in ${yearInfo?.label ?? ''}`} />
        <KpiCard loading={loading} label={`Attendances · ${yearInfo?.label ?? ''}${partial}`} value={here.total ? compact(here.total) : '—'}
          sub={here.total ? `${fmt(here.total)} across all programmes` : filtered ? `No reports from centres in ${scopeLabel}` : ''} />
        <KpiCard loading={loading} label="Young women" value={sexKnown ? pct(here.female, sexKnown) : '—'}
          sub={sexKnown ? `${compact(here.female)} women · ${compact(here.male)} men` : ''}
          footer={sexKnown ? <ShareBar label="Attendances by sex" parts={[
            { key: 'f', name: 'Young women', value: here.female, color: SEX_COLORS[mode].female },
            { key: 'm', name: 'Young men', value: here.male, color: SEX_COLORS[mode].male },
          ]} /> : undefined} />
        <KpiCard loading={loading} label="Skills & jobs programmes" value={skills ? compact(skills.total) : '—'}
          sub={skills && here.total ? `${pct(skills.total, here.total)} of attendances · ICT, TVET trades, job desk, entrepreneurship` : 'ICT, TVET trades, job desk, entrepreneurship'} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)]">
          <div className="flex h-full min-h-[380px] flex-col gap-2 sm:min-h-[460px]">
            <p className="text-xs text-muted">Click a centre to filter to its district.</p>
            <div className="flex-1">
              <CentresMap points={points} mode={mode} onPickDistrict={pickDistrict} exportTitle={`Youth centres · ${scopeLabel} · ${yearInfo?.label ?? ''}`}
                scopeIds={district ? [district.id] : province !== 'all' ? districts.filter((d) => d.province === province).map((d) => d.id) : null}
                filterLabel={district ? `${district.name} district` : province !== 'all' ? province : null}
                onClearFilter={onClearArea} />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <ChartCard title="Attendances by theme" subtitle={`${scopeLabel} · ${yearInfo?.label ?? ''}`} loading={loading}>
            {here.total ? <EChart option={themeOpt} height={210} label={`Youth centre attendances by theme, ${scopeLabel}`} />
              : <p className="py-6 text-center text-sm text-muted">No reports from youth centres in {scopeLabel} for this year.</p>}
          </ChartCard>
          <ChartCard title="Attendances per month" subtitle={`${scopeLabel} · July to June`} loading={loading}>
            {here.total ? <EChart option={monthOpt} height={230} label={`Youth centre attendances per month, ${scopeLabel}`} />
              : <p className="py-6 text-center text-sm text-muted">No monthly reports here.</p>}
          </ChartCard>
          <ChartCard title="Attendances per centre" subtitle={`${filtered ? `Centres in ${scopeLabel}` : 'All centres'} · ${yearInfo?.label ?? ''} · click to filter`} loading={loading}>
            {here.byCentre.length ? (
              <EChart option={centreOpt} height={Math.max(180, here.byCentre.length * 22 + 10)} label={`Youth centre attendances per centre, ${scopeLabel}`}
                onClick={(name) => { const c = centres.find((x) => x.name === name); if (c) pickDistrict(c.district); }} />
            ) : <p className="py-6 text-center text-sm text-muted">No reports from youth centres in {scopeLabel} for this year.</p>}
          </ChartCard>
        <ChartCard title="Programmes" subtitle={`Top 15 by attendances · ${scopeLabel} · ${yearInfo?.label ?? ''}`} loading={loading}
          action={<span className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
            {here.byTheme.map((t) => (
              <span key={t.id} className="inline-flex items-center gap-1"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: THEME_COLORS[mode][t.id] }} />{t.label}</span>
            ))}
          </span>}>
          {here.byProgramme.length ? <EChart option={progOpt} height={Math.min(15, here.byProgramme.length) * 26 + 40} label={`Youth centre programmes by attendances, ${scopeLabel}`} />
            : <p className="py-6 text-center text-sm text-muted">No programme reports here.</p>}
        </ChartCard>
        <section className="rounded-xl border border-line bg-card p-3 shadow-card sm:p-4" aria-labelledby="centre-health">
          <h3 id="centre-health" className="flex items-center gap-2 text-sm font-semibold text-ink"><HeartPulse size={15} className="text-accent" aria-hidden /> Health services</h3>
          <p className="mt-0.5 text-xs text-muted">{filtered ? `Centres in ${scopeLabel}` : 'All centres'}, {yearInfo?.label ?? ''}</p>
          {loading ? <div className="skeleton mt-3 h-24" /> : (
            <dl className="tabular mt-3 grid grid-cols-2 gap-3 text-sm">
              {[
                ['Counselled and tested (VCT)', h.counselledTested],
                ['Screened for STIs', h.stiScreened],
                ['Condom beneficiaries', h.condomBeneficiaries],
                ['Condoms distributed', h.condomsDistributed],
                ['Pregnancy tests', h.pregnancyTests],
              ].map(([label, v]) => (
                <div key={label as string} className="rounded-lg bg-surface px-3 py-2">
                  <dt className="text-[11px] text-muted">{label}</dt>
                  <dd className="text-lg font-semibold text-ink">{fmt(v as number)}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
        </div>
      </div>
    </div>
  );
}
