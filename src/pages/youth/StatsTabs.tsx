import { useMemo, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import EChart from '../../components/EChart';
import { ChartCard, KpiCard, ShareBar } from '../../components/Cards';
import { SEX_COLORS } from '../../charts/youthCharts';
import {
  BRANCH_COLORS, branchByGroupOption, branchDonutOption, employersOption, graduatesOption, internetOption, labourAreaOption, labourShareOption,
  labourStatusOption, neetGroupsOption, neetSexRoundsOption, povertyOption, provinceCompareOption, schoolRatesOption,
} from '../../charts/statsCharts';
import { neetBySex, neetGroupRate, shortProvince, type Economy, type Education, type Ict, type Labour, type Neet, type NeetGroup } from '../../data/stats';
import { compact, fmt, pct } from '../../lib/format';
import type { Mode } from '../../theme';

const p1 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v.toFixed(1)}%`);

/** "+3.1 points since 2018", or nothing without an earlier figure. */
function change(now: number | null | undefined, before: number | null | undefined, since: string | null | undefined, unit = ' points') {
  if (now === null || now === undefined || before === null || before === undefined || !since) return '';
  const d = now - before;
  return `${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}${unit} since ${since}`;
}

interface TabProps {
  mode: Mode;
  /** Province chosen above (full name) or 'all': highlighted where a table has provinces. */
  province: string;
  loading: boolean;
  failed: boolean;
  /** The district chart for this topic (built on the page, where the district data lives). */
  districtChart?: ReactNode;
  /** The topic's district map, with its controls. */
  map?: ReactNode;
  /** Charts built on the page from the district data (province and level pies), shown among the tab's own. */
  lead?: ReactNode;
  /** The province or district chosen above (its name), or null for all of Rwanda. */
  scope?: string | null;
}

/** Youth by labour force status in the chosen place (estimated from the district rates). */
export interface ScopeStatus { employed: number; unemployed: number; outside: number }

/** NEET in the chosen place: the youth-weighted LFS rate and, where known, NEET young women and men. */
export interface ScopeNeet { rate: number; districts: number; female: number | null; male: number | null }

/** On a chart with national figures only: says so while a province or district is chosen. */
function NationalTag({ scope }: { scope?: string | null }) {
  if (!scope) return null;
  return (
    <span title={`This survey publishes national figures only, so this chart does not change for ${scope}.`}
      className="whitespace-nowrap rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-muted ring-1 ring-inset ring-line">
      Rwanda only
    </span>
  );
}

/** Map on the left (kept in view while the charts scroll), every chart, the district charts last, on the right (as on the Youth population tab). */
function Body({ map, district, children }: { map?: ReactNode; district?: ReactNode; children: ReactNode }) {
  if (!map) return <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{children}{district}</div>;
  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)]">
          <div className="flex h-full min-h-[380px] flex-col gap-2 sm:min-h-[460px]">{map}</div>
        </div>
        <div className="space-y-4">{children}{district}</div>
      </div>
    </>
  );
}

/** Where the figures come from, and that the district filter does not reach them. */
function SourceNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-[12px] text-muted">
      <Info size={13} className="mt-0.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function Unavailable({ what }: { what: string }) {
  return (
    <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
      The {what} table could not be loaded. Check that your portal account can open it, then reload the page.
    </div>
  );
}

const Kpis = ({ children, five = false }: { children: ReactNode; five?: boolean }) => (
  <div className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${five ? 'sm:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4'}`}>{children}</div>
);

/* ------------------------------------------------------------------ Economic activity */

export function EconomyTab({ economy, mode, loading, failed, districtChart, map, scope }: TabProps & { economy: Economy | null }) {
  const donutOpt = useMemo(() => branchDonutOption(economy?.activities ?? [], mode), [economy, mode]);
  const groupOpt = useMemo(() => branchByGroupOption(economy?.activities ?? [], mode), [economy, mode]);
  const empOpt = useMemo(() => employersOption(economy?.employers ?? [], mode), [economy, mode]);
  const act = (name: string) => economy?.activities.find((a) => a.activity === name);
  const agri = act('Agriculture');
  const serv = act('Services');
  const ind = act('Industry');
  const priv = economy?.employers.find((e) => /private/i.test(e.sector));
  const pub = economy?.employers.find((e) => /public/i.test(e.sector));
  const period = economy?.period ?? 'EICV7';
  const branchBar = economy ? (
    <ShareBar label="Working youth by branch" parts={economy.activities.map((a) => ({ key: a.activity, name: a.activity, value: a.share, color: BRANCH_COLORS[mode][a.activity] ?? '#94a3b8' }))} />
  ) : undefined;

  if (failed) return <Unavailable what="economic activity" />;
  return (
    <div className="space-y-4">
      <SourceNote>Working youth (16–30) by the branch of their main job, from the {period} household survey (NISR, 2025). National figures, with splits by sex and urban or rural area; there are no district figures, so the district filter does not change them.</SourceNote>
      <Kpis>
        <KpiCard accent loading={loading} label={`Agriculture · ${period}`} value={p1(agri?.share)} sub={agri ? `of working youth · ${p1(agri.female)} of young women, ${p1(agri.rural)} in rural areas` : ''} footer={branchBar} />
        <KpiCard loading={loading} label={`Services · ${period}`} value={p1(serv?.share)} sub={serv ? `of working youth · ${p1(serv.urban)} in urban areas` : ''} />
        <KpiCard loading={loading} label={`Industry · ${period}`} value={p1(ind?.share)} sub={ind ? `of working youth · ${p1(ind.male)} of young men, ${p1(ind.female)} of young women` : ''} />
        <KpiCard loading={loading} label="Private sector employer" value={p1(priv?.pct)} sub={pub ? `of working youth · public sector ${p1(pub.pct)}` : 'of working youth'} />
      </Kpis>
      <Body map={map} district={districtChart}>
        <ChartCard title="Working youth by branch of activity" subtitle={`Share of youth in work · ${period}`} loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={donutOpt} height={210} label="Working youth by branch of economic activity" />
        </ChartCard>
        <ChartCard title="Who employs working youth" subtitle={`Institutional sector of the main job · ${period}`} loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={empOpt} height={210} label="Working youth by institutional sector" />
        </ChartCard>
        <ChartCard className="lg:col-span-2" title="Branch of activity, by sex and area"
          subtitle={`Each bar adds up to 100% of the working youth in that group · ${period}`} loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={groupOpt} height={250} label="Branch of economic activity for all working youth, by sex and by urban or rural area" />
        </ChartCard>
      </Body>
    </div>
  );
}

/* ------------------------------------------------------------------ Education */

export function EducationTab({ education, mode, province, loading, failed, districtChart, map, lead, scope }: TabProps & { education: Education | null }) {
  const highlight = province === 'all' ? null : shortProvince(province);
  const nat = education?.national;
  const litOpt = useMemo(() => provinceCompareOption((education?.byProvince ?? []).map((r) => ({ province: r.province, now: r.literacy, before: r.literacyBefore })),
    nat?.yearBefore ?? null, nat?.year ?? '', highlight, mode), [education, nat, highlight, mode]);
  const tvetRows = useMemo(() => (education?.byProvince ?? []).filter((r) => r.technical !== null)
    .map((r) => ({ province: r.province, now: r.technical!, before: r.technicalBefore })).sort((a, b) => b.now - a.now), [education]);
  const tvetOpt = useMemo(() => provinceCompareOption(tvetRows, nat?.yearBefore ?? null, nat?.year ?? '', highlight, mode), [tvetRows, nat, highlight, mode]);
  const gradOpt = useMemo(() => graduatesOption(education?.graduates ?? [], mode), [education, mode]);
  const rateOpt = useMemo(() => schoolRatesOption(education?.rates ?? [], mode), [education, mode]);
  const lastGrad = education?.graduates.at(-1);
  const firstGrad = education?.graduates[0];
  const overall = education?.rates.find((r) => r.level === 'Overall');
  const prov = highlight ? education?.byProvince.find((r) => r.province === highlight) : undefined;

  if (failed) return <Unavailable what="education" />;
  return (
    <div className="space-y-4">
      <SourceNote>Literacy and technical or vocational schooling by province (EICV5 2018, EICV7 2025), school progression rates ({education?.ratesYear || '2025'}) and higher learning graduates per year. National and provincial figures{highlight ? `: ${highlight} is highlighted` : ''}. Education completed per district comes from the NISR district table at the end.</SourceNote>
      <Kpis>
        <KpiCard accent loading={loading} label={`Youth literacy · ${prov ? prov.province : 'Rwanda'} ${nat?.year ?? ''}`} value={p1(prov ? prov.literacy : nat?.literacy)}
          sub={prov ? change(prov.literacy, prov.literacyBefore, nat?.yearBefore) : change(nat?.literacy, nat?.literacyBefore, nat?.yearBefore)} />
        <KpiCard loading={loading} label={`Attended TVET · ${prov ? prov.province : 'Rwanda'}`} value={p1(prov ? prov.technical : nat?.technical)}
          sub={`of youth · ${prov ? change(prov.technical, prov.technicalBefore, nat?.yearBefore) : change(nat?.technical, nat?.technicalBefore, nat?.yearBefore)}`} />
        <KpiCard loading={loading} label={`Higher learning graduates · Rwanda ${lastGrad?.year ?? ''}`} value={lastGrad ? fmt(lastGrad.male + lastGrad.female) : '—'}
          sub={lastGrad ? `${pct(lastGrad.female, lastGrad.male + lastGrad.female)} women${firstGrad && firstGrad !== lastGrad ? ` · ${fmt(firstGrad.male + firstGrad.female)} in ${firstGrad.year}` : ''}` : ''}
          footer={lastGrad ? <ShareBar label="Graduates by sex" parts={[
            { key: 'f', name: 'Women', value: lastGrad.female, color: SEX_COLORS[mode].female },
            { key: 'm', name: 'Men', value: lastGrad.male, color: SEX_COLORS[mode].male },
          ]} /> : undefined} />
        <KpiCard loading={loading} label={`School dropout · Rwanda ${education?.ratesYear ?? ''}`} value={p1(overall?.dropout)}
          sub={overall ? `all levels · repetition ${p1(overall.repetition)}, promotion ${p1(overall.promotion)}` : ''} />
      </Kpis>
      <Body map={map} district={districtChart}>
        {lead}
        <ChartCard title="Youth literacy by province" subtitle={`${nat?.yearBefore ?? ''} and ${nat?.year ?? ''} · share of youth who can read and write`} loading={loading}>
          <EChart option={litOpt} height={250} label="Youth literacy by province" />
        </ChartCard>
        <ChartCard title="Youth who attended a technical or vocational school" subtitle={`By province · ${nat?.yearBefore ?? ''} and ${nat?.year ?? ''}`} loading={loading}>
          <EChart option={tvetOpt} height={250} label="Share of youth who attended TVET, by province" />
        </ChartCard>
        <ChartCard title="Higher learning graduates" subtitle="Per academic year, women and men" loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={gradOpt} height={250} label="Higher learning graduates per year by sex" />
        </ChartCard>
        <ChartCard title="Promotion, repetition and dropout" subtitle={`By school level · ${education?.ratesYear ?? ''}`} loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={rateOpt} height={250} label="Promotion, repetition and dropout rates by school level" />
        </ChartCard>
      </Body>
    </div>
  );
}

/* ------------------------------------------------------------------ ICT */

export function IctTab({ ict, mode, province, loading, failed, districtChart, map, scope }: TabProps & { ict: Ict | null }) {
  const highlight = province === 'all' ? null : shortProvince(province);
  const nat = ict?.national;
  // EICV7 only: the 2018 (EICV5) figures in the table are left out, as asked by the Ministry.
  const ictRows = useMemo(() => [...(ict?.byProvince ?? [])].map((r) => ({ ...r, before: null })).sort((a, b) => b.now - a.now), [ict]);
  const compOpt = useMemo(() => provinceCompareOption(ictRows, null, `EICV7 (${nat?.year ?? ''})`, highlight, mode), [ictRows, nat, highlight, mode]);
  const netOpt = useMemo(() => internetOption(ict?.internet ?? [], mode), [ict, mode]);
  const urban = ict?.internet.find((r) => r.area === 'Urban');
  const rural = ict?.internet.find((r) => r.area === 'Rural');
  const prov = highlight ? ict?.byProvince.find((r) => r.province === highlight) : undefined;
  const lowest = ictRows.at(-1);
  const highest = ictRows[0];

  if (failed) return <Unavailable what="ICT" />;
  return (
    <div className="space-y-4">
      <SourceNote>Youth computer literacy by province and internet use by area, from the EICV7 household survey ({nat?.year || '2025'}). National and provincial figures{highlight ? `: ${highlight} is highlighted` : ''}; the district filter does not change them.</SourceNote>
      <Kpis>
        <KpiCard accent loading={loading} label={`Computer literacy · ${prov ? prov.province : 'Rwanda'} · EICV7`} value={p1(prov ? prov.now : nat?.computerLiteracy)}
          sub="of youth can use a computer" />
        <KpiCard loading={loading} label="Internet use · Rwanda · EICV7" value={p1(nat?.internetUse)} sub="of youth use the internet" />
        <KpiCard loading={loading} label="Urban–rural internet gap" value={urban && rural ? `${(urban.pct - rural.pct).toFixed(1)} pts` : '—'}
          sub={urban && rural ? `${p1(urban.pct)} urban · ${p1(rural.pct)} rural` : ''} />
        <KpiCard loading={loading} label="Computer literacy range" value={highest && lowest ? `${p1(lowest.now)} – ${p1(highest.now)}` : '—'}
          sub={highest && lowest ? `${lowest.province} lowest · ${highest.province} highest` : ''} />
      </Kpis>
      <Body map={map} district={districtChart}>
        <ChartCard title="Youth computer literacy by province" subtitle={`EICV7 (${nat?.year ?? ''}) · share of youth who can use a computer`} loading={loading}>
          <EChart option={compOpt} height={250} label="Youth computer literacy by province" />
        </ChartCard>
        <ChartCard title="Youth using the internet" subtitle={`Urban, rural and all of Rwanda · EICV7 (${ict?.internetYear ?? ''})`} loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={netOpt} height={250} label="Share of youth using the internet, urban, rural and national" />
        </ChartCard>
      </Body>
    </div>
  );
}

/* ------------------------------------------------------------------ Labour */

export function LabourTab({ labour, mode, loading, failed, districtChart, map, lead, scope, scopeStatus }: TabProps & { labour: Labour | null; scopeStatus?: ScopeStatus | null }) {
  const last = labour?.rounds.at(-1);
  const statusOpt = useMemo(() => labourStatusOption(labour?.rounds ?? [], mode), [labour, mode]);
  // A province or district chosen: its status, estimated from the NISR district rates; otherwise the latest survey round.
  const local = scope && scopeStatus ? scopeStatus : null;
  const shareOpt = useMemo(() => (local ? labourShareOption({ period: '', ...local }, mode) : last ? labourShareOption(last, mode) : {}), [local, last, mode]);
  const areaPeriods = [...new Set((labour?.byArea ?? []).map((r) => r.period))];
  const areaPeriod = areaPeriods.at(-1) ?? '';
  const areaOpt = useMemo(() => labourAreaOption(labour?.byArea ?? [], areaPeriod, mode), [labour, areaPeriod, mode]);
  const l = labour?.latest;
  const prev = labour?.previous;
  const before = labour?.rounds.at(-2);

  if (failed) return <Unavailable what="labour force" />;
  const localAll = local ? local.employed + local.unemployed + local.outside : 0;
  const localForce = local ? local.employed + local.unemployed : 0;
  return (
    <div className="space-y-4">
      <SourceNote>Youth (16–30) in and out of the labour force, from the Labour Force Survey rounds{labour?.rounds.length ? ` (${labour.rounds.map((r) => r.period).join(', ')})` : ''}, with unemployment per province, employment per district and each district's employment status (2025, NISR district rates). {local ? `The cards and the status pie show ${scope}, estimated from those district rates; charts marked "Rwanda only" have national figures.` : 'Pick a province or district to see its own figures.'}</SourceNote>
      {local ? (
        <Kpis>
          <KpiCard accent loading={loading} label={`Youth unemployment · ${scope}`} value={localForce ? p1((local.unemployed / localForce) * 100) : '—'}
            sub={`${fmt(Math.round(local.unemployed))} unemployed youth (est.) · Rwanda ${p1(l?.unemploymentRate)}`} />
          <KpiCard loading={loading} label={`Employed youth · ${scope}`} value={compact(Math.round(local.employed))}
            sub={`${pct(local.employed, localAll)} of youth (employment-to-population, est.)`} />
          <KpiCard loading={loading} label={`Labour force participation · ${scope}`} value={localAll ? p1((localForce / localAll) * 100) : '—'}
            sub={`${fmt(Math.round(localForce))} youth in the labour force (est.)`} />
          <KpiCard loading={loading} label={`Outside the labour force · ${scope}`} value={compact(Math.round(local.outside))}
            sub={`${pct(local.outside, localAll)} of youth: studying, at home or not looking`} />
        </Kpis>
      ) : (
      <Kpis>
        <KpiCard accent loading={loading} label={`Youth unemployment · ${l?.period ?? ''}`} value={p1(l?.unemploymentRate)}
          sub={l ? `${fmt(l.unemployed)} unemployed${prev ? ` · ${change(l.unemploymentRate, prev.unemploymentRate, prev.period)}` : ''}` : ''} />
        <KpiCard loading={loading} label={`Employed youth · ${last?.period ?? ''}`} value={last ? compact(last.employed) : '—'}
          sub={last && before ? `${last.employed >= before.employed ? '+' : ''}${fmt(last.employed - before.employed)} since ${before.period}` : ''} />
        <KpiCard loading={loading} label={`Labour force participation · ${l?.period ?? ''}`} value={p1(l?.participation)}
          sub={l ? `${fmt(l.labourForce)} youth in the labour force` : ''} />
        <KpiCard loading={loading} label={`Outside the labour force · ${last?.period ?? ''}`} value={last ? compact(last.outside) : '—'}
          sub={last ? `${pct(last.outside, last.employed + last.unemployed + last.outside)} of youth: studying, at home or not looking` : ''} />
      </Kpis>
      )}
      <Body map={map} district={districtChart}>
        <ChartCard title={local ? `Employment status · ${scope}` : 'Employment status'}
          subtitle={local ? 'Youth employed, unemployed, outside the labour force · estimated from the NISR 2025 district rates' : `All youth: employed, unemployed, outside the labour force · ${last?.period ?? ''}`} loading={loading}>
          <EChart option={shareOpt} height={210} label="Youth by labour force status" />
        </ChartCard>
        {lead}
        <ChartCard title="Status across survey rounds" subtitle={labour?.rounds.slice(-2).map((r) => r.period).join(' and ')} loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={statusOpt} height={210} label="Employed, unemployed and outside the labour force, per survey round" />
        </ChartCard>
        {areaPeriod && (
          <ChartCard className="lg:col-span-2" title="Where youth in each status live" subtitle={`Urban and rural shares · ${areaPeriod}${areaPeriods.length > 1 ? ` (earlier round: ${areaPeriods.slice(0, -1).join(', ')})` : ''}`} loading={loading} action={<NationalTag scope={scope} />}>
            <EChart option={areaOpt} height={170} label="Urban and rural share of employed, unemployed and inactive youth" />
          </ChartCard>
        )}
      </Body>
    </div>
  );
}

/* ------------------------------------------------------------------ NEET */

/** The NEET rate per group (neet_stats_categories), one chart each. */
const GROUP_CHARTS = [
  { title: 'NEET rate by sex', subtitle: 'Share of young women and of young men who are NEET', match: /^sex/i, height: 140 },
  { title: 'NEET rate by education level', subtitle: 'Share of the youth at each level who are NEET', match: /educ/i, height: 220 },
  { title: 'NEET rate by subsistence farming', subtitle: 'Youth who took part in subsistence agriculture, and who did not', match: /agricult|farm/i, height: 140 },
] as const;

export function NeetTab({ neet, mode, loading, failed, districtChart, map, lead, scope, scopeNeet, groups = null, groupsFailed = false }: TabProps & {
  neet: Neet | null; scopeNeet?: ScopeNeet | null;
  /** The NEET rate per group of youth (LFS 2025), from its own table. */
  groups?: NeetGroup[] | null; groupsFailed?: boolean;
}) {
  const last = neet?.rounds.at(-1);
  const prev = neet?.rounds.at(-2);
  const sexOpt = useMemo(() => neetSexRoundsOption(neet?.rounds ?? [], mode), [neet, mode]);
  const povOpt = useMemo(() => (neet ? povertyOption(neet.poverty, mode) : {}), [neet, mode]);
  const split = last ? neetBySex(last) : null;
  const eduNow = neet?.byEducation.at(-1);
  const lowEdu = eduNow ? eduNow.levels.filter((x) => /none|primary/i.test(x.level)).reduce((a, x) => a + x.pct, 0) : null;
  const pov = neet?.poverty;
  const local = scope && scopeNeet ? scopeNeet : null;
  // The groups table is LFS 2025: the national rate it is read against is that round's, when the NEET table has it.
  const national = last && /2025/.test(last.period) ? { rate: last.rate, period: last.period } : null;
  // One chart per group: sex, education, subsistence farming.
  const groupOpts = useMemo(() => Object.fromEntries(GROUP_CHARTS.map((c) => [c.title,
    neetGroupsOption((groups ?? []).filter((g) => c.match.test(g.category)), national, mode)])), [groups, national?.rate, national?.period, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const women = neetGroupRate(groups, /^sex/i, /^(female|women)/i);
  const men = neetGroupRate(groups, /^sex/i, /^(male|men)/i);
  const hasGroups = !!groups?.length;

  if (failed) return <Unavailable what="NEET" />;
  return (
    <div className="space-y-4">
      <SourceNote>Youth not in employment, education or training, from the Labour Force Survey rounds, with the highest level NEET youth attained and youth poverty (EICV7). National figures, with the NEET rate per province and per district (LFS 2025).</SourceNote>
      <Kpis five={hasGroups || (loading && !groupsFailed)}>
        {local ? (
          <KpiCard accent loading={loading} label={`Youth NEET rate · ${scope}`} value={p1(local.rate)}
            sub={`LFS 2025 district rate${local.districts > 1 ? 's, youth-weighted' : ''} · Rwanda ${p1(last?.rate)}`} />
        ) : (
          <KpiCard accent loading={loading} label={`Youth NEET rate · ${last?.period ?? ''}`} value={p1(last?.rate)}
            sub={last ? change(last.rate, prev?.rate, prev?.period) || 'of youth 16–30' : ''} />
        )}
        {local && local.female !== null && local.male !== null ? (
          <KpiCard loading={loading} label={`NEET youth · ${scope}`} value={fmt(Math.round(local.female + local.male))}
            sub={`${fmt(Math.round(local.female))} young women · ${fmt(Math.round(local.male))} young men (est.)`}
            footer={<ShareBar label="NEET youth by sex" parts={[
              { key: 'f', name: 'Young women', value: local.female, color: SEX_COLORS[mode].female },
              { key: 'm', name: 'Young men', value: local.male, color: SEX_COLORS[mode].male },
            ]} />} />
        ) : (
          <KpiCard loading={loading} label={`NEET youth · ${last?.period ?? ''}`} value={last ? fmt(last.count) : '—'}
            sub={split ? `${fmt(split.female)} young women · ${fmt(split.male)} young men` : ''}
            footer={split ? <ShareBar label="NEET youth by sex" parts={[
              { key: 'f', name: 'Young women', value: split.female, color: SEX_COLORS[mode].female },
              { key: 'm', name: 'Young men', value: split.male, color: SEX_COLORS[mode].male },
            ]} /> : undefined} />
        )}
        {(hasGroups || (loading && !groupsFailed)) && (
          <KpiCard loading={loading} label="NEET rate · young women · Rwanda 2025" value={p1(women)}
            sub={women !== null && men !== null ? `young men ${p1(men)} · ${(women / men).toFixed(1)}× as likely` : ''} />
        )}
        <KpiCard loading={loading} label={`NEET with primary or less · Rwanda ${eduNow?.period ?? ''}`} value={p1(lowEdu)} sub="no schooling or primary only" />
        <KpiCard loading={loading} label="Youth below the poverty line · Rwanda" value={p1(pov?.youthBelowLine)}
          sub={pov ? `${p1(pov.youthExtreme)} in extreme poverty · whole population ${p1(pov.overallBelowLine)}` : ''} />
      </Kpis>
      <Body map={map} district={districtChart}>
        {lead}
        <ChartCard title="NEET young women and men" subtitle="Per survey round" loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={sexOpt} height={240} label="NEET young women and men per survey round" />
        </ChartCard>
        {groupsFailed ? (
          <div className="lg:col-span-2"><Unavailable what="NEET rate by group" /></div>
        ) : (hasGroups || loading) && GROUP_CHARTS.map((c) => (
          <ChartCard key={c.title} title={c.title} loading={loading}
            subtitle={`${c.subtitle} · Labour Force Survey 2025`} action={<NationalTag scope={scope} />}>
            <EChart option={groupOpts[c.title]} height={c.height} label={`Youth ${c.title}`} />
          </ChartCard>
        ))}
        <ChartCard className="lg:col-span-2" title="Poverty: youth and the whole population" subtitle="Share below the poverty line and in extreme poverty (EICV7)" loading={loading} action={<NationalTag scope={scope} />}>
          <EChart option={povOpt} height={220} label="Poverty rates for youth and for the whole population" />
        </ChartCard>
      </Body>
    </div>
  );
}
