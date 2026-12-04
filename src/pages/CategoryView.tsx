import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Award, Info, MapPinned, TrendingDown, TrendingUp } from 'lucide-react';
import EChart from '../components/EChart';
import { ChartCard, KpiCard, ShareBar } from '../components/Cards';
import Segmented from '../components/Segmented';
import DistrictTable from '../components/DistrictTable';
import FlagshipList from '../components/FlagshipList';
import { breakdownOption, gapRankOption, GAP_COLOR } from '../charts/gapCharts';
import { cropHectaresOption, cropsOption, fmtHa, foodBasketTreemapOption, industryOption } from '../charts/economyCharts';
import { hectaresByDistrict, siteHa } from '../data/foodBasket';
import { EXTRA_SERVICES, LAYERS, layerPath, layerWhere, sectorLabel, type SectorId, type WhereContext } from '../config/sectors';
import { COFFEE_TREE_FIELDS, coffeeTreesFor, parseCoffeeTrees, type SectorTrees } from '../data/coffeeTrees';
import { rankOption } from '../charts/districtCharts';
import { areaLabel, areaShortLabel, PROVINCES, type Area } from '../data/area';
import type { LayerStats } from '../data/economy';
import { densityValues, fmtDensity, type DensityMeasure } from '../data/density';
import { categoryCounts, districtRates, PER, MIN_COVERAGE } from '../data/gaps';
import { defaultFilter, selectSector, type SectorFilter } from '../data/sectorFilter';
import { flagshipsInArea, located, type FlagshipSet } from '../data/flagships';
import { coopsInArea, summarizeCoops, type CoopSet } from '../data/cooperatives';
import { SEX_COLORS } from '../charts/youthCharts';
import type { District } from '../data/youth';
import { basketInArea, type AreaData } from '../hooks/useArea';
import { useCategoryDetail } from '../hooks/useCategoryDetail';
import { AuthExpiredError, queryAll, type FoodBasket } from '../lib/api';
import { fmt, pct } from '../lib/format';
import { SECTOR_COLORS, useTheme } from '../theme';
import EconomyMap from '../maps/EconomyMap';

export interface CategoryViewProps {
  cat: SectorId;
  stats: LayerStats[];
  districts: District[];
  area: Area | null;
  areaData: AreaData;
  whereCtx: WhereContext;
  foodBasket: FoodBasket | null;
  flagships: FlagshipSet | null;
  cooperatives?: CoopSet | null;
  /** FDA categories and employees for the area (null while loading). */
  industries: { category: unknown; employee: unknown }[] | null;
  loading: boolean;
  onPickArea: (code: string | null) => void;
}

export const DATA_NOTE = 'Counts are what is mapped; low figures can mean the layer has not been collected there yet.';

const PARKS_DEF = LAYERS.find((l) => l.key === 'industrial-parks')!;

/**
 * One category, built around the Minister's question: where are its opportunities for young people? Every rate
 * is sites per 10,000 youth (16–30); districts are compared with each other, never with a national benchmark.
 */
export default function CategoryView({ cat, stats, districts, area, areaData, whereCtx, foodBasket, flagships, cooperatives = null, industries, loading, onPickArea }: CategoryViewProps) {
  const { mode } = useTheme();
  const color = SECTOR_COLORS[cat][mode];
  const label = sectorLabel(cat);
  const layers = LAYERS.filter((l) => l.sector === cat);
  const scopeLabel = areaLabel(area);
  const shortLabel = areaShortLabel(area);
  const provinceCode = area?.code[0] ?? null;
  const provinceName = PROVINCES.find((p) => p.code === provinceCode)?.name;
  const districtCode = area && area.code.length >= 2 ? area.code.slice(0, 2) : null;
  const pickedDistrict = districtCode ? districts.find((d) => d.id === districtCode) ?? null : null;

  // Rates per district for this category.
  const counts = useMemo(() => categoryCounts(stats, cat), [stats, cat]);
  const scopeDistricts = useMemo(() => (provinceCode ? districts.filter((d) => d.id.startsWith(provinceCode)) : districts), [districts, provinceCode]);
  const rows = useMemo(() => districtRates(counts, scopeDistricts), [counts, scopeDistricts]);
  const rated = rows.filter((r) => r.rate !== null);
  const anything = rated.some((r) => r.count > 0);
  const best = anything ? rated[0] : undefined;
  const worst = anything ? rated[rated.length - 1] : undefined;
  const picked = pickedDistrict ? rows.find((r) => r.id === pickedDistrict.id) : undefined;
  const pickedRank = picked ? rated.indexOf(picked) : -1;
  const none = rated.filter((r) => r.count === 0).length;

  // Sites and youth in the area itself (youth is known per district, so not below district level).
  const ok = new Set(stats.filter((s) => s.status === 'ok').map((s) => s.key));
  const counted = layers.filter((l) => !l.defaultHidden && ok.has(l.key));
  const byLayer = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of stats) {
      if (s.status !== 'ok' || !layers.some((l) => l.key === s.key)) continue;
      let n = 0;
      if (!area) for (const v of s.byDistrict.values()) n += v;
      else if (area.level === 'province' || area.level === 'district') n = area.districtIds.reduce((a, id) => a + (s.byDistrict.get(id) ?? 0), 0);
      else n = areaData.counts?.get(s.key) ?? 0;
      m.set(s.key, n);
    }
    return m;
  }, [stats, area, areaData.counts, cat]); // eslint-disable-line react-hooks/exhaustive-deps
  const sites = counted.reduce((a, l) => a + (byLayer.get(l.key) ?? 0), 0);
  const areaYouth = !area ? districts.reduce((a, d) => a + (d.total || 0), 0)
    : area.level === 'province' || area.level === 'district' ? districts.filter((d) => area.districtIds.includes(d.id)).reduce((a, d) => a + (d.total || 0), 0)
      : null;
  const areaRate = areaYouth ? (sites / areaYouth) * PER : null;
  const rankWithin = provinceName ? `districts in ${provinceName}` : 'districts';

  // The map: this category alone, its sites by default (each layer its own colour and shape); the distribution,
  // districts shaded per 10,000 youth, on request. The choice holds while other areas are picked.
  const [filter, setFilter] = useState<SectorFilter>(() => selectSector(defaultFilter(), cat));
  const [measure, setMeasure] = useState<DensityMeasure>('perYouth');
  const [view, setView] = useState<'sites' | 'districts'>('sites');
  const densityData = useMemo(() => densityValues(categoryCounts(stats, cat, filter.hidden), districts, measure), [stats, cat, filter.hidden, districts, measure]);
  const density = view === 'districts' ? { data: densityData, measure, onMeasure: setMeasure } : null;

  const detail = useCategoryDetail(cat, area, whereCtx);
  const [parks, setParks] = useState<Record<string, unknown>[] | null>(null);
  useEffect(() => {
    if (cat !== 'industry') return;
    let live = true;
    setParks(null);
    queryAll(layerPath(PARKS_DEF), layerWhere(PARKS_DEF, area, whereCtx), 'name,detail_lu2,area_ha,district')
      .then((r) => live && setParks(r))
      .catch((e) => live && !(e instanceof AuthExpiredError) && setParks([]));
    return () => {
      live = false;
    };
  }, [cat, area, whereCtx]);

  // Coffee trees per sector (2015): read once on the Agriculture tab, shown per district or, inside one, per sector.
  const [coffeeTrees, setCoffeeTrees] = useState<SectorTrees[] | null>(null);
  useEffect(() => {
    if (cat !== 'agriculture' || coffeeTrees) return;
    let live = true;
    queryAll(`${EXTRA_SERVICES.coffeeTrees}/0`, '1=1', COFFEE_TREE_FIELDS)
      .then((r) => live && setCoffeeTrees(parseCoffeeTrees(r)))
      .catch((e) => live && !(e instanceof AuthExpiredError) && setCoffeeTrees([]));
    return () => {
      live = false;
    };
  }, [cat, coffeeTrees]);
  const trees = useMemo(() => (coffeeTrees ? coffeeTreesFor(coffeeTrees, area, districts) : null), [coffeeTrees, area, districts]);
  const treesOpt = useMemo(() => (trees ? rankOption(trees.rows, trees.level === 'sector' ? trees.picked : districtCode, mode, {
    name: 'Coffee trees (2015)', color: '#92400e', show: (v) => fmt(Math.round(v)), axis: (v) => (v >= 1e6 ? `${v / 1e6}M` : v >= 1e3 ? `${v / 1e3}k` : String(v)),
    footnote: 'coffee tree census 2015',
  }) : {}), [trees, districtCode, mode]);
  const rankOpt = useMemo(() => gapRankOption(rows, districtCode, mode, color), [rows, districtCode, mode, color]);
  const pickDistrict = (id: string) => onPickArea(id === districtCode ? null : id);
  const pickByName = (name: string) => {
    const d = districts.find((x) => x.name === name);
    if (d) pickDistrict(d.id);
  };
  const basketHere = useMemo(() => (cat === 'agriculture' ? basketInArea(foodBasket, area) : []), [cat, foodBasket, area]);
  const haHere = useMemo(() => basketHere.reduce((a, s) => a + siteHa(s), 0), [basketHere]);
  const cropHaOpt = useMemo(() => cropHectaresOption(basketHere, mode), [basketHere, mode]);
  const basketHa = useMemo(
    () => (cat === 'agriculture' && foodBasket ? hectaresByDistrict(foodBasket.features, scopeDistricts) : []),
    [cat, foodBasket, scopeDistricts],
  );
  const basketHaNone = basketHa.filter((d) => d.ha <= 0);
  const treemapOpt = useMemo(() => foodBasketTreemapOption(basketHa, districtCode, mode), [basketHa, districtCode, mode]);
  const flagshipsHere = useMemo(() => (cat === 'agriculture' ? flagshipsInArea(flagships?.sites ?? [], area) : []), [cat, flagships, area]);
  const flagshipsUnlocated = cat === 'agriculture' && !area ? (flagships?.sites ?? []).filter((s) => located(s) === 'none') : [];
  const coopsHere = useMemo(
    () => (cat === 'agriculture' && cooperatives ? coopsInArea(cooperatives.coops, area, areaData.rings) : []),
    [cat, cooperatives, area, areaData.rings],
  );
  const coopSum = useMemo(() => summarizeCoops(coopsHere), [coopsHere]);
  const coopTop = useMemo(() => [...coopsHere].filter((c) => c.members !== null).sort((a, b) => b.members! - a.members!).slice(0, 5), [coopsHere]);
  const healthRows = cat === 'health' ? counted.map((l) => ({ value: l.title, count: byLayer.get(l.key) ?? 0 })).sort((a, b) => b.count - a.count) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-ink sm:text-lg">
            <span aria-hidden className="h-4 w-1 rounded-full" style={{ background: color }} />
            {label} <span className="font-normal text-muted">· {scopeLabel}</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted sm:text-[13px]">Where {label.toLowerCase()} opportunities are mapped, compared with the young people living there.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard accent loading={loading} icon={<MapPinned size={13} />} label={`Sites mapped · ${shortLabel}`} value={fmt(sites)}
          sub={areaRate !== null ? `${fmtDensity(areaRate)} per 10,000 youth · ${fmt(areaYouth!)} youth` : 'Youth is known per district only'}
          title={`${label} sites mapped here${layers.some((l) => l.defaultHidden) ? ' (Bralirwa selling points not counted)' : ''}. The rate uses the youth (16–30) population.`} />
        <KpiCard loading={loading} icon={<AlertTriangle size={13} />} label={provinceName ? `Districts with none mapped · ${provinceName}` : 'Districts with none mapped'}
          value={`${none} of ${rated.length}`} sub={`No ${label.toLowerCase()} site on record`}
          title={`Districts with no ${label.toLowerCase()} site on record. ${DATA_NOTE}`} />
        {picked ? (
          <KpiCard loading={loading} icon={<Award size={13} />} label={`Rank per 10,000 youth · ${picked.name}`} value={pickedRank >= 0 ? `${pickedRank + 1} of ${rated.length}` : '—'}
            sub={picked.rate !== null ? `${fmtDensity(picked.rate)} per 10,000 youth · ${fmt(picked.count)} sites` : ''}
            title={`Where this district stands among the ${rankWithin}.`} />
        ) : (
          <KpiCard loading={loading} icon={<TrendingUp size={13} />} label="Best served" value={best?.name ?? '—'}
            sub={best ? `${fmtDensity(best.rate!)} per 10,000 youth · ${fmt(best.count)} sites` : ''}
            title={`The ${rankWithin.replace('districts', 'district')} with the most ${label.toLowerCase()} sites per young person.`} />
        )}
        <KpiCard loading={loading} icon={<TrendingDown size={13} />} label="Fewest per 10,000 youth" value={worst?.name ?? '—'}
          sub={worst ? `${fmtDensity(worst.rate!)} per 10,000 youth · ${worst.count === 0 ? 'none mapped' : `${fmt(worst.count)} sites`}` : ''}
          title={`The ${rankWithin.replace('districts', 'district')} with the fewest sites per young person. ${DATA_NOTE}`} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex min-h-[440px] flex-col gap-2 sm:min-h-[500px] print:min-h-[420px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">{view === 'districts'
              ? `Districts shaded by ${label.toLowerCase()} sites${measure === 'perYouth' ? ' per 10,000 youth' : ''}. Click a district to pick it.`
              : 'Click a cluster to zoom in, a point for details, or a district to pick it.'}</p>
            <Segmented label="Map view" value={view} onChange={setView}
              options={[{ value: 'sites', label: 'Sites' }, { value: 'districts', label: 'Distribution' }]} />
          </div>
          <div className="flex-1">
            <EconomyMap filter={filter} onFilter={setFilter} area={area} areaRings={areaData.rings} onSelect={onPickArea} mode={mode}
              foodBasket={foodBasket} flagships={flagships} cooperatives={cooperatives} whereCtx={whereCtx} sectorCounts={{ [cat]: sites }} layerCounts={byLayer}
              colorBy="layer"
              shownTotal={sites} scopeTotal={sites} scopeLabel={scopeLabel} density={density} />
          </div>
        </div>

        <ChartCard title={`${label} per 10,000 youth, by district`}
          subtitle={`${provinceName ? `Districts in ${provinceName}` : 'All 30 districts'}, most first · click to pick`}
          loading={loading}>
          {anything ? (
            <EChart option={rankOpt} height={Math.max(180, rated.length * 22 + 16)} label={`${label} sites per 10,000 youth by district`} onClick={pickByName} />
          ) : (
            <p className="py-8 text-center text-sm text-muted">Nothing mapped for {label} in {provinceName ?? 'Rwanda'} yet.</p>
          )}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="What is mapped" subtitle={`Layers in ${label} · ${scopeLabel}`} loading={loading}
          action={<span title={`Coverage: districts where the layer has at least one record. Under ${MIN_COVERAGE} of 30 means the layer was collected in a few places only.`} className="text-muted"><Info size={15} aria-hidden /></span>}>
          <ul className="divide-y divide-line/70">
            {layers.map((l) => {
              const s = stats.find((x) => x.key === l.key);
              const failed = !s || s.status !== 'ok';
              const cov = failed ? 0 : [...s.byDistrict.values()].filter((n) => n > 0).length;
              return (
                <li key={l.key} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{l.title}</span>
                    <span className="mt-1 flex items-center gap-2 text-[11px] text-muted">
                      <span className="h-1 w-20 overflow-hidden rounded-full bg-surface" aria-hidden>
                        <span className="block h-full rounded-full" style={{ width: `${(cov / 30) * 100}%`, background: cov < MIN_COVERAGE ? GAP_COLOR[mode] : color }} />
                      </span>
                      {failed ? 'Could not be loaded' : `${cov} of 30 districts`}
                      {!failed && cov < MIN_COVERAGE && <span className="rounded-full bg-gap-soft px-1.5 py-px font-medium text-gap">Few districts</span>}
                      {l.defaultHidden && <span className="rounded-full bg-surface px-1.5 py-px">Not counted in rates</span>}
                    </span>
                  </span>
                  <span className="tabular shrink-0 text-right text-ink2">{failed ? <AlertTriangle size={14} className="text-amber-500" aria-label="Not loaded" /> : `${fmt(byLayer.get(l.key) ?? 0)} sites`}</span>
                </li>
              );
            })}
          </ul>
        </ChartCard>

        {detail.groups.map((g) => (
          <ChartCard key={g.title} title={g.title} subtitle={scopeLabel} loading={detail.loading}>
            {g.rows.length ? (
              <>
                <EChart option={breakdownOption(g.rows, mode, color)} height={Math.max(120, Math.min(12, g.rows.length) * 26 + 10)} label={`${g.title}, ${scopeLabel}`} />
                <ul className="sr-only">{g.rows.map((r) => <li key={r.value}>{r.value}</li>)}</ul>
              </>
            ) : <p className="py-6 text-center text-sm text-muted">None mapped in {shortLabel}.</p>}
          </ChartCard>
        ))}
        {detail.loading && !detail.groups.length && <ChartCard title="Breakdown" loading><span /></ChartCard>}

        {cat === 'health' && (
          <ChartCard title="Facilities by type" subtitle={scopeLabel} loading={loading}>
            <EChart option={breakdownOption(healthRows, mode, color)} height={Math.max(120, healthRows.length * 28 + 10)} label={`Health facilities by type, ${scopeLabel}`} />
          </ChartCard>
        )}

        {cat === 'industry' && (
          <ChartCard title="Food & beverage industries" subtitle={`By FDA category · ${scopeLabel}`} loading={industries === null}>
            {industries && industries.length === 0
              ? <p className="py-6 text-center text-sm text-muted">No FDA-registered industries mapped in {shortLabel}.</p>
              : <EChart option={industryOption(industries ?? [], mode)} height={230} label={`Food and beverage industries by category, ${scopeLabel}`} />}
          </ChartCard>
        )}
        {cat === 'industry' && (
          <ChartCard title="Industrial parks & special economic zones" subtitle={scopeLabel} loading={parks === null}>
            {parks && parks.length ? (
              <ul className="divide-y divide-line/70 text-sm">
                {parks.map((p, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3 py-1.5">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{String(p.name ?? 'Unnamed')}</span>
                      <span className="text-[11px] text-muted">{[p.detail_lu2, p.district].filter(Boolean).map(String).join(' · ')}</span>
                    </span>
                    {Number(p.area_ha) > 0 && <span className="tabular shrink-0 text-xs text-ink2">{fmt(Math.round(Number(p.area_ha)))} ha</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="py-6 text-center text-sm text-muted">No industrial park mapped in {shortLabel}.</p>}
          </ChartCard>
        )}

        {cat === 'agriculture' && foodBasket && (
          <ChartCard title="Food basket crops" subtitle={`Sites growing each crop, by season · ${scopeLabel}`}>
            {basketHere.length
              ? <EChart option={cropsOption(basketHere, null, mode)} height={260} label={`Most common food basket crops by season, ${scopeLabel}`} />
              : <p className="py-6 text-center text-sm text-muted">No food basket sites mapped in {shortLabel}.</p>}
          </ChartCard>
        )}
        {cat === 'agriculture' && foodBasket && (
          <ChartCard title="Food basket crops by area"
            subtitle={`Hectares of the sites growing each crop, by season · ${scopeLabel}${haHere ? ` · ${fmtHa(haHere)} in all` : ''}`}
            action={<span title="The survey records one area per site, not per crop: a site growing several crops counts its whole area under each, so the bars add up to more than the land itself." className="text-muted"><Info size={15} aria-hidden /></span>}>
            {haHere > 0
              ? <EChart option={cropHaOpt} height={320} label={`Food basket hectares by crop and season, ${scopeLabel}`} />
              : <p className="py-6 text-center text-sm text-muted">No food basket area recorded in {shortLabel}.</p>}
          </ChartCard>
        )}
        {cat === 'agriculture' && foodBasket && (
          <ChartCard title="Food basket area per district" className="lg:col-span-2"
            subtitle={`${provinceName ? `Districts in ${provinceName}` : 'All 30 districts'} · each box sized by its hectares, darker green for more · click to pick`}>
            {basketHa.length > basketHaNone.length ? (
              <EChart option={treemapOpt} height={provinceName ? 320 : 440} label="Food basket hectares per district" onClick={pickByName} />
            ) : (
              <p className="py-6 text-center text-sm text-muted">No food basket area recorded in {provinceName ?? 'Rwanda'}.</p>
            )}
            {basketHaNone.length > 0 && basketHa.length > basketHaNone.length && (
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                No area recorded: {basketHaNone.map((d) => d.name).join(', ')}.
              </p>
            )}
          </ChartCard>
        )}
        {cat === 'agriculture' && (
          <ChartCard title={trees?.level === 'sector' ? `Coffee trees per sector · ${trees.place ?? ''}` : 'Coffee trees per district'} className="lg:col-span-2"
            subtitle={trees ? `2015 count · ${fmt(Math.round(trees.total))} trees in ${trees.level === 'sector' ? trees.place : shortLabel}${trees.level === 'district' ? ' · click a bar to pick the district' : ''}` : 'Loading'}
            loading={coffeeTrees === null}
            action={<span title="Coffee trees counted per administrative sector in 2015. Context for the coffee washing stations: a figure per sector, not opportunity sites, so it is not counted in the totals above." className="text-muted"><Info size={15} aria-hidden /></span>}>
            {trees && trees.rows.length ? (
              <EChart option={treesOpt} height={Math.max(200, trees.rows.length * 22 + 16)} label={`Coffee trees in 2015 per ${trees.level}`}
                onClick={trees.level === 'district' ? pickByName : undefined} />
            ) : <p className="py-6 text-center text-sm text-muted">No coffee trees recorded in {shortLabel}.</p>}
          </ChartCard>
        )}
        {cat === 'agriculture' && cooperatives && (
          <ChartCard title="Agriculture cooperatives" className="lg:col-span-2"
            subtitle={`${fmt(coopSum.count)} cooperatives · ${fmt(coopSum.members)} members · ${scopeLabel}`}
            action={<span title="From the agriculture cooperatives register (almost all livestock). Members are as recorded; in some rows men and women do not add up to the total, so the split uses men + women." className="text-muted"><Info size={15} aria-hidden /></span>}>
            {coopSum.count ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted">Cooperatives by activity</p>
                  <EChart option={breakdownOption(coopSum.byActivity, mode, color)} height={Math.max(120, coopSum.byActivity.length * 26 + 10)}
                    label={`Agriculture cooperatives by activity, ${scopeLabel}`} />
                </div>
                <div className="space-y-4">
                  {coopSum.men + coopSum.women > 0 && (
                    <div>
                      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">Members by sex</p>
                      <ShareBar label={`Members: ${pct(coopSum.women, coopSum.men + coopSum.women)} women, ${pct(coopSum.men, coopSum.men + coopSum.women)} men`} parts={[
                        { key: 'women', name: 'Women', value: coopSum.women, color: SEX_COLORS[mode].female },
                        { key: 'men', name: 'Men', value: coopSum.men, color: SEX_COLORS[mode].male },
                      ]} />
                      <p className="tabular mt-1.5 flex flex-wrap gap-x-4 text-xs text-ink2">
                        <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: SEX_COLORS[mode].female }} aria-hidden />
                          Women <b className="text-ink">{fmt(coopSum.women)}</b> · {pct(coopSum.women, coopSum.men + coopSum.women)}</span>
                        <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: SEX_COLORS[mode].male }} aria-hidden />
                          Men <b className="text-ink">{fmt(coopSum.men)}</b> · {pct(coopSum.men, coopSum.men + coopSum.women)}</span>
                      </p>
                    </div>
                  )}
                  {coopTop.length > 0 && (
                    <div>
                      <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted">Largest by members</p>
                      <ol className="divide-y divide-line/70 text-xs">
                        {coopTop.map((c) => (
                          <li key={c.id} className="flex items-baseline justify-between gap-3 py-1.5">
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-ink" title={c.name}>{c.name}</span>
                              <span className="text-[11px] text-muted">{[c.activity, c.sector ? `${c.sector}, ${c.district}` : c.district].join(' · ')}</span>
                            </span>
                            <span className="tabular shrink-0 text-ink2">{fmt(c.members!)}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              </div>
            ) : <p className="py-6 text-center text-sm text-muted">No agriculture cooperatives recorded in {shortLabel}.</p>}
          </ChartCard>
        )}
        {cat === 'agriculture' && flagships && (
          <ChartCard title="Youth agri flagship projects" className="lg:col-span-2"
            subtitle={`${fmt(flagshipsHere.length + flagshipsUnlocated.length)} sites · ${scopeLabel} · each site shown as the sector or district it names`}>
            <FlagshipList sites={flagshipsHere} unlocated={flagshipsUnlocated} onPickDistrict={(id) => pickDistrict(id)} />
          </ChartCard>
        )}
      </div>

      <ChartCard title="All districts compared" loading={loading}
        subtitle={`${provinceName ? `Districts in ${provinceName}` : 'All 30 districts'} · sites per 10,000 youth · click a column to sort, a row to pick`}>
        <DistrictTable rows={rows} selected={districtCode} onPick={pickDistrict} />
      </ChartCard>

      <p className="flex items-start gap-2 text-xs text-muted"><Info size={13} className="mt-px shrink-0" aria-hidden />{DATA_NOTE}</p>
    </div>
  );
}
