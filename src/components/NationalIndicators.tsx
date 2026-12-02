import { useMemo } from 'react';
import { Info } from 'lucide-react';
import EChart from './EChart';
import { ChartCard, KpiCard, ShareBar } from './Cards';
import { SEX_COLORS } from '../charts/youthCharts';
import { activityOption, employersOption, internetOption, labourOption, neetEducationOption, provinceCompareOption } from '../charts/statsCharts';
import { shortProvince } from '../data/stats';
import { useYouthStats } from '../hooks/useYouthStats';
import { compact, fmt } from '../lib/format';
import type { Mode } from '../theme';

const p1 = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${v.toFixed(1)}%`);

/** Shown on cards whose source table has no provincial breakdown, while a province is chosen. */
function NationalOnly() {
  return (
    <span title="The source table has national figures only" className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] font-medium text-muted">
      National only
    </span>
  );
}

function Unavailable() {
  return <p className="py-6 text-center text-sm text-muted">This table could not be loaded.</p>;
}

/**
 * National (and provincial) youth indicators from the Ministry's statistics tables.
 * Survey figures, so the district filter does not apply; a chosen province is
 * highlighted where the table has provinces.
 */
export default function NationalIndicators({ province, mode }: { province: string; mode: Mode }) {
  const s = useYouthStats();
  const { labour, neet, education, ict, economy, population, loading } = s;
  const highlight = province === 'all' ? null : shortProvince(province);

  const labourOpt = useMemo(() => labourOption(labour?.rounds ?? [], mode), [labour, mode]);
  const neetOpt = useMemo(() => neetEducationOption(neet?.byEducation ?? [], mode), [neet, mode]);
  const literacyOpt = useMemo(
    () => provinceCompareOption((education?.byProvince ?? []).map((r) => ({ province: r.province, now: r.literacy, before: r.literacyBefore })),
      education?.national?.yearBefore ?? null, education?.national?.year ?? '', highlight, mode),
    [education, highlight, mode],
  );
  const computerOpt = useMemo(
    () => provinceCompareOption(ict?.byProvince ?? [], ict?.national.computerLiteracyBefore !== null ? '2018' : null, '2025', highlight, mode),
    [ict, highlight, mode],
  );
  const internetOpt = useMemo(() => internetOption(ict?.internet ?? [], mode), [ict, mode]);
  const activityOpt = useMemo(() => activityOption(economy?.activities ?? [], mode), [economy, mode]);
  const employersOpt = useMemo(() => employersOption(economy?.employers ?? [], mode), [economy, mode]);

  // The table gives each sex's share of NEET youth (female + male = 100%); turned into counts here.
  const neetSplit = neet?.latest && neet.latest.count > 0 && neet.latest.female + neet.latest.male > 0
    ? {
      female: Math.round((neet.latest.count * neet.latest.female) / (neet.latest.female + neet.latest.male)),
      male: Math.round((neet.latest.count * neet.latest.male) / (neet.latest.female + neet.latest.male)),
    }
    : null;
  const lit = education?.national;
  // Province figures where the table has them; everything else stays national and says so.
  const litProv = highlight ? education?.byProvince.find((r) => r.province === highlight) : undefined;
  const compProv = highlight ? ict?.byProvince.find((r) => r.province === highlight) : undefined;
  const nat = (label: string) => (highlight ? `${label} · Rwanda` : label);
  const badge = highlight ? <NationalOnly /> : undefined;
  const growth = population?.before && population.now ? ((population.now - population.before) / population.before) * 100 : null;

  return (
    <section className="space-y-4 pt-2" aria-labelledby="national-indicators">
      <div className="flex flex-wrap items-end justify-between gap-2 border-t border-line pt-5">
        <div>
          <h2 id="national-indicators" className="text-lg font-semibold tracking-tight text-ink">National youth indicators</h2>
          <p className="mt-0.5 max-w-3xl text-sm text-muted">
            Survey figures from the Ministry's youth statistics tables.
            {growth !== null && population?.now && <> Youth population: {compact(population.before!)} in EICV5 (2018), {compact(population.now)} in EICV7 (2025), {growth >= 0 ? '+' : ''}{growth.toFixed(0)}%.</>}
          </p>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Info size={13} aria-hidden /> National and provincial figures: not filtered by district{highlight ? `; ${highlight} highlighted` : ''}.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard accent loading={loading} label={nat('Youth unemployment')} value={p1(labour?.latest?.unemploymentRate)}
          sub={labour?.latest ? `${labour.latest.period} · ${compact(labour.latest.labourForce)} in labour force` : 'Not available'} />
        <KpiCard loading={loading} label={nat('NEET youth')} value={p1(neet?.latest?.rate)}
          sub={neetSplit ? `${compact(neetSplit.female)} female · ${compact(neetSplit.male)} male` : 'Not available'}
          title={neet?.latest ? `${fmt(neet.latest.count)} NEET youth (${neet.latest.period}): ${neet.latest.female}% female, ${neet.latest.male}% male` : undefined}
          footer={neetSplit ? (
            <ShareBar label={`NEET youth: ${neet!.latest!.female}% female, ${neet!.latest!.male}% male`} parts={[
              { key: 'female', name: 'Female', value: neetSplit.female, color: SEX_COLORS[mode].female },
              { key: 'male', name: 'Male', value: neetSplit.male, color: SEX_COLORS[mode].male },
            ]} />
          ) : undefined} />
        {litProv ? (
          <KpiCard loading={loading} label={`Literacy · ${highlight}`} value={p1(litProv.literacy)}
            sub={`National ${p1(lit?.literacy)}${litProv.literacyBefore !== null ? ` · ${p1(litProv.literacyBefore)} in ${lit?.yearBefore}` : ''}`} />
        ) : (
          <KpiCard loading={loading} label={highlight ? nat('Literacy') : 'Literacy'} value={p1(lit?.literacy)}
            sub={lit && lit.literacyBefore !== null ? `${(lit.literacy - lit.literacyBefore) >= 0 ? '+' : ''}${(lit.literacy - lit.literacyBefore).toFixed(1)} pts since ${lit.yearBefore}` : 'Not available'} />
        )}
        {compProv ? (
          <KpiCard loading={loading} label={`Computer literacy · ${highlight}`} value={p1(compProv.now)}
            sub={`National ${p1(ict?.national.computerLiteracy)}${compProv.before !== null ? ` · ${p1(compProv.before)} in 2018` : ''}`} />
        ) : (
          <KpiCard loading={loading} label={highlight ? nat('Computer literacy') : 'Computer literacy'} value={p1(ict?.national.computerLiteracy)}
            sub={ict?.national.computerLiteracyBefore != null ? `${p1(ict.national.computerLiteracyBefore)} in 2018` : 'Not available'} />
        )}
        <KpiCard loading={loading} label={nat('Internet use')} value={p1(ict?.national.internetUse)}
          sub={ict?.internet.length ? ict.internet.map((r) => `${r.pct}% ${r.area.toLowerCase()}`).join(' · ') : 'Not available'} />
        <KpiCard loading={loading} label={nat('Below poverty line')} value={p1(neet?.poverty.youthBelowLine)}
          sub={neet?.poverty.youthExtreme != null ? `${neet.poverty.youthExtreme}% in extreme poverty` : 'Not available'} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ChartCard action={badge} title="Labour force status" subtitle={labour?.rounds.length ? `Youth 16–30 · ${labour.rounds.map((r) => r.period).join(' vs ')}` : 'Youth 16–30'} loading={loading}>
          {labour ? <EChart option={labourOpt} height={230} label="Youth by labour force status, by survey round" /> : <Unavailable />}
        </ChartCard>

        <ChartCard action={badge} title="NEET youth by education" subtitle={neet?.latest ? `Not in employment, education or training · ${neet.latest.period}` : 'Not in employment, education or training'} loading={loading}>
          {neet ? <EChart option={neetOpt} height={230} label="Share of NEET youth by education level" /> : <Unavailable />}
        </ChartCard>

        <ChartCard action={badge} title="Main activity of working youth" subtitle="Share of employed youth by sector and sex · EICV7" loading={loading}>
          {economy ? <EChart option={activityOpt} height={230} label="Main economic activity of working youth, by sex" /> : <Unavailable />}
        </ChartCard>

        <ChartCard title="Literacy by province" subtitle={lit ? `${lit.yearBefore ?? ''}${lit.yearBefore ? ' vs ' : ''}${lit.year}${highlight ? ` · ${highlight} highlighted` : ''}` : ''} loading={loading}>
          {education ? <EChart option={literacyOpt} height={250} label="Youth literacy rate by province" /> : <Unavailable />}
        </ChartCard>

        <ChartCard title="Computer literacy by province" subtitle={`2018 vs 2025${highlight ? ` · ${highlight} highlighted` : ''}`} loading={loading}>
          {ict ? <EChart option={computerOpt} height={250} label="Youth computer literacy by province" /> : <Unavailable />}
        </ChartCard>

        <ChartCard action={badge} title="Internet use" subtitle="Youth using the internet · 2025" loading={loading}>
          {ict ? <EChart option={internetOpt} height={250} label="Youth internet use, urban and rural" /> : <Unavailable />}
        </ChartCard>


        <ChartCard action={badge} title="Who employs working youth" subtitle="EICV7" loading={loading}>
          {economy ? <EChart option={employersOpt} height={230} label="Share of working youth by employer type" /> : <Unavailable />}
        </ChartCard>
      </div>
      {s.failed.length > 0 && !loading && (
        <p className="text-xs text-muted">Some tables could not be loaded ({s.failed.join(', ')}); their cards are empty. {fmt(6 - s.failed.length)} of 6 loaded.</p>
      )}
    </section>
  );
}
