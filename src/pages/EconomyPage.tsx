import { useEffect, useMemo, useRef, useState } from 'react';
import FloatingClear from '../components/FloatingClear';
import { Database, Info, MapPinned, PieChart, TrendingDown, TrendingUp, Users } from 'lucide-react';
import EChart from '../components/EChart';
import CategoryTabs from '../components/CategoryTabs';
import CategoryView from './CategoryView';
import AreaPicker from '../components/AreaPicker';
import { ChartCard, KpiCard } from '../components/Cards';
import { coverageOption, cropsOption, layerOption, sectorOption, districtRankingOption } from '../charts/economyCharts';
import { cellTarget, heatmapOption } from '../charts/gapCharts';
import { LAYERS, SECTORS, layerPath, layerWhere, sectorLabel, type SectorId, type WhereContext } from '../config/sectors';
import { PROVINCES, areaLabel, areaShortLabel, describeArea } from '../data/area';
import { aggregate, type LayerStats, type Scope } from '../data/economy';
import { PER_YOUTH, densityValues, fmtDensity, type DensityMeasure } from '../data/density';
import { defaultFilter, isDefault, layerShown, type SectorFilter } from '../data/sectorFilter';
import { gapMatrix } from '../data/gaps';
import { useCategoryTab } from '../hooks/useCategoryTab';
import { useDistricts } from '../hooks/useDistricts';
import { basketInArea, useAreaData, useAreaSelection, useDistrictUnits } from '../hooks/useArea';
import { useLayerStats } from '../hooks/useLayerStats';
import { AuthExpiredError, queryAll } from '../lib/api';
import { fmt, pct } from '../lib/format';
import { useTheme } from '../theme';
import EconomyMap from '../maps/EconomyMap';
import FlagshipList from '../components/FlagshipList';
import { flagshipsInArea, located } from '../data/flagships';

const FDA_DEF = LAYERS.find((l) => l.key === 'fda-industries')!;
const FDA_LAYER = layerPath(FDA_DEF);

export default function EconomyPage() {
  const { mode } = useTheme();
  const { districts, loading: districtsLoading } = useDistricts();
  const { stats, pointIds, foodBasket, flagships, cooperatives, loading: statsLoading } = useLayerStats();
  const [areaCode, setArea] = useAreaSelection();
  const [tab, setTab] = useCategoryTab();
  const [filter, setFilter] = useState<SectorFilter>(defaultFilter);
  const controlsRef = useRef<HTMLDivElement>(null);
  const { active, hidden } = filter;
  const [industries, setIndustries] = useState<{ category: unknown; employee: unknown }[] | null>(null);

  // The picked area, with the names of every level above it (sectors, cells and villages come per district).
  const districtCode = areaCode && areaCode.length >= 2 ? areaCode.slice(0, 2) : null;
  const { units, failed: unitsFailed } = useDistrictUnits(districtCode);
  const area = useMemo(() => describeArea(areaCode, districts, units), [areaCode, districts, units]);
  const districtNames = useMemo(() => new Map(districts.map((d) => [d.id, d.name])), [districts]);
  const baseCtx = useMemo<WhereContext>(() => ({ names: districtNames, pointIds }), [districtNames, pointIds]);
  const areaData = useAreaData(area, baseCtx, foodBasket, flagships, cooperatives);
  const whereCtx = useMemo<WhereContext>(() => ({ ...baseCtx, spatialIds: areaData.spatialIds }), [baseCtx, areaData.spatialIds]);
  const areaPending = (!!areaCode && !area && !unitsFailed) || areaData.loading;
  const loading = districtsLoading || statsLoading || areaPending;

  const scope = useMemo<Scope | null>(() => {
    if (!area) return null;
    if (area.level === 'province' || area.level === 'district') return { districtIds: area.districtIds };
    return { districtIds: area.districtIds, counts: areaData.counts ?? new Map() };
  }, [area, areaData.counts]);

  // FDA categories and employees for the current area.
  useEffect(() => {
    let live = true;
    setIndustries(null);
    // FDA records carry names only; wait for the names before filtering by area.
    if (areaCode && (!area || !whereCtx.names.size)) return;
    queryAll(FDA_LAYER, layerWhere(FDA_DEF, area, whereCtx), 'category,employee')
      .then((rows) => live && setIndustries(rows as { category: unknown; employee: unknown }[]))
      .catch((e) => live && !(e instanceof AuthExpiredError) && setIndustries([]));
    return () => {
      live = false;
    };
  }, [areaCode, area, whereCtx]);

  const summary = useMemo(() => aggregate(stats, active, scope, districts, hidden), [stats, active, scope, districts, hidden]);
  const allCategories = useMemo(() => aggregate(stats, new Set(SECTORS.map((s) => s.id)), scope, districts), [stats, scope, districts]);
  // Top districts: across Rwanda, or across the province the area is in.
  const provinceCode = areaCode?.[0] ?? null;
  const rankDistricts = useMemo(() => (provinceCode ? districts.filter((d) => d.id.startsWith(provinceCode)) : districts), [districts, provinceCode]);
  const ranking = useMemo(() => aggregate(stats, active, null, rankDistricts, hidden), [stats, active, rankDistricts, hidden]);
  const scopeLabel = areaLabel(area);
  const shortLabel = areaShortLabel(area);
  const provinceName = PROVINCES.find((p) => p.code === provinceCode)?.name;

  const chipCounts = useMemo(() => Object.fromEntries(allCategories.bySector.map((s) => [s.id, s.count])) as Partial<Record<SectorId, number>>, [allCategories]);
  const activeList = SECTORS.filter((s) => active.has(s.id)).map((s) => s.id);
  const sectorOpt = useMemo(() => sectorOption(summary.bySector, mode, true), [summary.bySector, mode]);
  // Data coverage is for checking the data, so it stays folded away until asked for.
  const [showCoverage, setShowCoverage] = useState(false);
  const layerOpt = useMemo(() => layerOption(summary.byLayer, mode), [summary.byLayer, mode]);
  const highlightDistrict = districtCode;
  const topOpt = useMemo(() => districtRankingOption(ranking.byDistrict, activeList, highlightDistrict, mode), [ranking.byDistrict, activeList.join(), highlightDistrict, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const covOpt = useMemo(() => coverageOption(summary.coverage, area ? shortLabel : null, mode), [summary.coverage, area, shortLabel, mode]);
  const basketHere = useMemo(() => basketInArea(foodBasket, area), [foodBasket, area]);
  const flagshipsHere = useMemo(() => flagshipsInArea(flagships?.sites ?? [], area), [flagships, area]);
  const flagshipsUnlocated = useMemo(() => (area ? [] : (flagships?.sites ?? []).filter((s) => located(s) === 'none')), [flagships, area]);
  const flagshipYouth = [...flagshipsHere, ...flagshipsUnlocated].reduce((a, s) => a + (s.youthJobs ?? 0), 0);
  const cropOpt = useMemo(() => cropsOption(basketHere, null, mode), [basketHere, mode]);
  // Records of one layer in the current area.
  const countOf = (s: LayerStats | undefined) => {
    if (!s) return 0;
    if (!scope) return [...s.byDistrict.values()].reduce((a, b) => a + b, 0);
    if (scope.counts) return scope.counts.get(s.key) ?? 0;
    return scope.districtIds.reduce((a, id) => a + (s.byDistrict.get(id) ?? 0), 0);
  };
  // Youth living in the area (known per district, so not below district level), for the rate per 10,000 youth.
  const areaYouth = !area ? districts.reduce((a, d) => a + (d.total || 0), 0)
    : area.level === 'province' || area.level === 'district'
      ? districts.filter((d) => area.districtIds.includes(d.id)).reduce((a, d) => a + (d.total || 0), 0)
      : null;
  const rate = areaYouth ? (summary.total / areaYouth) * PER_YOUTH : null;
  // Records per layer in the current area, for the map's filter panel.
  const layerCounts = useMemo(
    () => new Map(stats.filter((s) => s.status === 'ok').map((s) => [s.key, countOf(s)])),
    [stats, scope], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // The map opens on districts shaded by opportunity density; picking a category (or an area below the province)
  // shows the sites instead.
  const [densityMeasure, setDensityMeasure] = useState<DensityMeasure>('perYouth');
  const densityOn = isDefault(filter) && (!area || area.level === 'province');
  // Opportunities per district for the categories and layers shown.
  const shownByDistrict = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of stats) {
      if (s.status !== 'ok' || !layerShown(filter, s.key)) continue;
      for (const [id, n] of s.byDistrict) counts.set(id, (counts.get(id) ?? 0) + n);
    }
    return counts;
  }, [stats, filter]);
  const densityData = useMemo(() => densityValues(shownByDistrict, districts, densityMeasure), [shownByDistrict, districts, densityMeasure]);

  // The cards: youth in the area, and how its districts compare per 10,000 youth (across Rwanda or the province).
  const perYouth = useMemo(
    () => [...densityValues(shownByDistrict, rankDistricts, 'perYouth').values()].filter((d) => d.youth > 0).sort((a, b) => b.value - a.value),
    [shownByDistrict, rankDistricts],
  );
  const nationalYouth = districts.reduce((a, d) => a + (d.total || 0), 0);
  const pickedDistrict = districtCode ? districts.find((d) => d.id === districtCode) ?? null : null;
  const cardYouth = areaYouth ?? pickedDistrict?.total ?? null;
  const pickedRank = pickedDistrict ? perYouth.findIndex((d) => d.id === pickedDistrict.id) : -1;
  const highest = perYouth[0];
  const lowest = perYouth[perYouth.length - 1];
  const leadCategory = [...summary.bySector].sort((a, b) => b.count - a.count).find((c) => c.count > 0);
  const rankWithin = provinceName ? `districts in ${provinceName}` : 'districts';
  const density = densityOn ? { data: densityData, measure: densityMeasure, onMeasure: setDensityMeasure } : null;

  // Every district in scope against every category: its sites per 10,000 youth, each category on its own scale.
  const matrix = useMemo(() => gapMatrix(stats, rankDistricts, SECTORS.map((s) => s.id)), [stats, rankDistricts]);
  const heatOpt = useMemo(() => heatmapOption(matrix, mode, districtCode), [matrix, mode, districtCode]);
  const openCell = (name: string) => {
    const t = cellTarget(name);
    if (t) openFromChart(t.cat, t.district);
  };
  // A chart further down opens a category: go back to the top, where its tab starts.
  function openFromChart(cat: SectorId, district?: string) {
    setTab(cat, district);
    controlsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // The area, and on the overview the map's own category and layer choices, cleared from the floating pill.
  const customLayers = !tab && !isDefault(filter);
  const activeFilters = [
    areaCode ? (area ? shortLabel : 'Selected area') : null,
    customLayers ? 'Categories on the map' : null,
  ].filter((f): f is string => !!f);
  const clearFilters = () => {
    setArea(null);
    if (customLayers) setFilter(defaultFilter());
  };

  const pickByName = (name: string) => {
    const d = districts.find((x) => x.name === name);
    if (d) setArea(d.id === areaCode ? null : d.id);
  };

  return (
    <div className="space-y-4">
      <div ref={controlsRef} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">Economic Opportunity Mapping</h1>
          <p className="mt-0.5 text-[13px] text-muted sm:text-sm">Existing economic activity by category, from province down to village.</p>
        </div>
        <AreaPicker code={areaCode} onChange={setArea} districts={districts} units={units} unitsFailed={unitsFailed} />
      </div>

      <CategoryTabs tab={tab} counts={chipCounts} failed={allCategories.failed} onTab={(t) => setTab(t)} />

      {tab ? (
        <CategoryView key={tab} cat={tab} stats={stats} districts={districts} area={area} areaData={areaData} whereCtx={whereCtx} foodBasket={foodBasket}
          flagships={flagships} cooperatives={cooperatives} industries={industries} loading={loading} onPickArea={setArea} />
      ) : (<>
      {!active.has('agriculture') && (
        <p className="-mt-1 text-[12px] text-muted">
          Agriculture is left out of these figures: its sites are mostly rural farmland and would outweigh the other categories.{' '}
          <button type="button" onClick={() => setTab('agriculture')} className="tap font-medium text-accent hover:underline">See its own tab</button>
          {' '}or switch it on in the map legend.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard accent loading={loading} icon={<MapPinned size={13} />} label={`Mapped opportunities · ${shortLabel}`} value={fmt(summary.total)}
          sub={rate !== null ? `${fmtDensity(rate)} per 10,000 youth · ${fmt(areaYouth!)} youth` : scopeLabel}
          title={`Sites mapped for the categories shown${layerShown(filter, 'bralirwa') ? '' : ' (Bralirwa selling points hidden)'}. The rate uses the youth (16–30) population.`} />
        <KpiCard loading={districtsLoading} icon={<Users size={13} />}
          label={`Youth 16–30 · ${areaYouth === null && pickedDistrict ? pickedDistrict.name : shortLabel}`}
          value={cardYouth !== null ? fmt(cardYouth) : '—'}
          sub={cardYouth !== null && nationalYouth ? (area ? `${pct(cardYouth, nationalYouth)} of Rwanda's youth${areaYouth === null ? ' (whole district)' : ''}` : 'All 30 districts') : ''}
          title="Young people aged 16–30 living here (youth_district). Below district level only the district's total is known." />
        {pickedDistrict ? (
          <KpiCard loading={loading} icon={<TrendingUp size={13} />} label={`Rank per 10,000 youth · ${pickedDistrict.name}`}
            value={pickedRank >= 0 ? `${pickedRank + 1} of ${perYouth.length}` : '—'}
            sub={pickedRank >= 0 ? `${fmtDensity(perYouth[pickedRank].value)} per 10,000 youth · highest ${highest.name} (${fmtDensity(highest.value)})` : ''}
            title={`Where this district stands among the ${rankWithin}, for the categories shown.`} />
        ) : (
          <KpiCard loading={loading} icon={<TrendingUp size={13} />} label="Most per 10,000 youth" value={highest?.name ?? '—'}
            sub={highest ? `${fmtDensity(highest.value)} per 10,000 youth · ${fmt(highest.count)} opportunities` : ''}
            title={`The best-served of the ${rankWithin}, for the categories shown.`} />
        )}
        {pickedDistrict ? (
          <KpiCard loading={loading} icon={<PieChart size={13} />} label={`Leading category · ${shortLabel}`} value={leadCategory ? sectorLabel(leadCategory.id) : '—'}
            sub={leadCategory ? `${pct(leadCategory.count, summary.total)} of what is mapped here · ${fmt(leadCategory.count)} sites` : 'Nothing mapped here'} />
        ) : (
          <KpiCard loading={loading} icon={<TrendingDown size={13} />} label="Fewest per 10,000 youth" value={lowest?.name ?? '—'}
            sub={lowest ? `${fmtDensity(lowest.value)} per 10,000 youth · ${fmt(lowest.count)} opportunities` : ''}
            title={`The least-served of the ${rankWithin}, for the categories shown. Mapping is uneven, so few records can also mean a gap in the data.`} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)]">
          <div className="flex h-full min-h-[440px] flex-col gap-2 sm:min-h-[480px]">
            <p className="text-xs text-muted">{density
              ? 'Districts shaded by opportunities mapped. Open a category tab for its own figures, or click a district to filter.'
              : 'Click a cluster to zoom in, a point for details, or a district to filter.'}</p>
            <div className="flex-1">
              <EconomyMap filter={filter} onFilter={setFilter} area={area} areaRings={areaData.rings} onSelect={setArea} mode={mode}
                foodBasket={foodBasket} flagships={flagships} cooperatives={cooperatives} whereCtx={whereCtx}
                sectorCounts={chipCounts} layerCounts={layerCounts} shownTotal={summary.total} scopeTotal={allCategories.total} scopeLabel={scopeLabel} density={density} />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <ChartCard title="Opportunities by category" subtitle={`${scopeLabel} · click a category to open it`} loading={loading}>
            <EChart option={sectorOpt} height={Math.max(120, summary.bySector.length * 30 + 10)} label={`Mapped opportunities by category, ${scopeLabel}`}
              onClick={(_, i) => { const id = summary.bySector[i]?.id; if (id) openFromChart(id); }} />
          </ChartCard>

          <ChartCard title="Opportunities per district"
            subtitle={`${provinceName ? `All districts in ${provinceName}` : 'All 30 districts'}, most mapped first · click to filter`} loading={districtsLoading || statsLoading}>
            <EChart option={topOpt} height={Math.max(160, ranking.byDistrict.length * 22 + 10)} label="Mapped opportunities per district, by category" onClick={pickByName} />
          </ChartCard>

          <ChartCard title="Opportunities" subtitle={scopeLabel} loading={loading}>
            <EChart option={layerOpt} height={Math.max(140, summary.byLayer.length * 24 + 10)} label={`Mapped opportunities, ${scopeLabel}`} />
          </ChartCard>


          {active.has('agriculture') && !hidden.has('food-basket') && foodBasket && (
            <ChartCard title="Food basket crops" subtitle={`Sites growing each crop, by season · ${scopeLabel}`}>
              {basketHere.length ? (
                <EChart option={cropOpt} height={260} label={`Most common food basket crops by season, ${scopeLabel}`} />
              ) : (
                <p className="py-6 text-center text-sm text-muted">No food basket sites mapped in {shortLabel}.</p>
              )}
            </ChartCard>
          )}

          {active.has('projects') && !hidden.has('flagships') && flagships && (
            <ChartCard title="Youth agri flagship projects"
              subtitle={`${fmt(flagshipsHere.length + flagshipsUnlocated.length)} sites · ${scopeLabel}${flagshipYouth ? ` · ${fmt(flagshipYouth)} youth members / jobs recorded` : ''}`}
              action={<span title="The flagship table has no coordinates: each site is shown on the map as the sector it names, or its whole district (dashed outline) when no sector is given. Sites with no district yet are listed but not mapped." className="text-muted"><Info size={15} aria-hidden /></span>}>
              <FlagshipList sites={flagshipsHere} unlocated={flagshipsUnlocated} onPickDistrict={(id) => setArea(id === areaCode ? null : id)} />
            </ChartCard>
          )}

          <ChartCard title="Opportunities per 10,000 youth, by district and category"
            subtitle={`${provinceName ? `Districts in ${provinceName}` : 'All 30 districts'} · each box: the district's rate as a % of the highest district in that category · click a box to open it`}
            loading={districtsLoading || statsLoading}
            action={<span title="Each cell is the district's mapped sites per 10,000 youth for that category, shaded against the district with the most in the same category. Counts are what is mapped; low figures can mean the layer has not been collected there yet." className="text-muted"><Info size={15} aria-hidden /></span>}>
            <EChart option={heatOpt} height={Math.max(260, matrix.rows.length * 24 + 90)} label="Opportunities per 10,000 youth, by district and category" onClick={openCell} />
          </ChartCard>

          {showCoverage ? (
            <ChartCard title="Data coverage" subtitle="How many of the 30 districts each layer has records for" loading={loading}
              action={<div className="flex items-center gap-2">
                <span title="Several layers were collected mainly in Kigali. A short bar means the layer is incomplete, not that an area lacks opportunities." className="text-muted"><Info size={15} aria-hidden /></span>
                <button type="button" onClick={() => setShowCoverage(false)} className="tap rounded-md px-1.5 py-0.5 text-xs font-medium text-muted hover:bg-surface hover:text-ink">Hide</button>
              </div>}>
              <EChart option={covOpt} height={Math.max(160, summary.coverage.length * 24 + 10)} label="Number of districts covered by each layer" />
            </ChartCard>
          ) : (
            <button type="button" onClick={() => setShowCoverage(true)} aria-expanded={false}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line px-3 py-2.5 text-xs font-medium text-muted transition hover:border-accent hover:text-accent print:hidden">
              <Database size={14} aria-hidden /> Show data coverage per layer
            </button>
          )}
        </div>
      </div>
      </>)}

      <FloatingClear filters={activeFilters} onClear={clearFilters} watch={controlsRef} />
    </div>
  );
}
