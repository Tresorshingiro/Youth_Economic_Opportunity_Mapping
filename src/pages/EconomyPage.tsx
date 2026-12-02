import { useEffect, useMemo, useState } from 'react';
import { Briefcase, GraduationCap, Info, MapPinned, PieChart } from 'lucide-react';
import EChart from '../components/EChart';
import SectorChips from '../components/SectorChips';
import AreaPicker from '../components/AreaPicker';
import { ChartCard, KpiCard, ShareBar } from '../components/Cards';
import { coverageOption, cropsOption, industryOption, layerOption, sectorOption, districtRankingOption } from '../charts/economyCharts';
import { LAYERS, SECTORS, layerPath, layerWhere, sectorLabel, type SectorId, type WhereContext } from '../config/sectors';
import { PROVINCES, areaLabel, areaShortLabel, describeArea } from '../data/area';
import { aggregate, type LayerStats, type Scope } from '../data/economy';
import { PER_YOUTH, fmtDensity } from '../data/density';
import { defaultFilter, layerShown, selectSector, toggleLayer, toggleSector, type SectorFilter } from '../data/sectorFilter';
import { useDistricts } from '../hooks/useDistricts';
import { basketInArea, useAreaData, useAreaSelection, useDistrictUnits } from '../hooks/useArea';
import { useLayerStats } from '../hooks/useLayerStats';
import { AuthExpiredError, queryAll } from '../lib/api';
import { fmt, pct } from '../lib/format';
import { SECTOR_COLORS, useTheme } from '../theme';
import EconomyMap from '../maps/EconomyMap';

const FDA_DEF = LAYERS.find((l) => l.key === 'fda-industries')!;
const FDA_LAYER = layerPath(FDA_DEF);
/** The category colour, lighter for each further layer, so a category's layers stay apart in the mix bar. */
const shade = (hex: string, i: number) => `${hex}${Math.round(255 * Math.max(0.35, 1 - i * 0.2)).toString(16).padStart(2, '0')}`;

export default function EconomyPage() {
  const { mode } = useTheme();
  const { districts, loading: districtsLoading } = useDistricts();
  const { stats, pointIds, foodBasket, loading: statsLoading } = useLayerStats();
  const [areaCode, setArea] = useAreaSelection();
  const [filter, setFilter] = useState<SectorFilter>(defaultFilter);
  const { active, hidden } = filter;
  const [industries, setIndustries] = useState<{ category: unknown; employee: unknown }[] | null>(null);

  // The picked area, with the names of every level above it (sectors, cells and villages come per district).
  const districtCode = areaCode && areaCode.length >= 2 ? areaCode.slice(0, 2) : null;
  const { units, failed: unitsFailed } = useDistrictUnits(districtCode);
  const area = useMemo(() => describeArea(areaCode, districts, units), [areaCode, districts, units]);
  const districtNames = useMemo(() => new Map(districts.map((d) => [d.id, d.name])), [districts]);
  const baseCtx = useMemo<WhereContext>(() => ({ names: districtNames, pointIds }), [districtNames, pointIds]);
  const areaData = useAreaData(area, baseCtx, foodBasket);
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
  const sectorOpt = useMemo(() => sectorOption(summary.bySector, mode), [summary.bySector, mode]);
  const layerOpt = useMemo(() => layerOption(summary.byLayer, mode), [summary.byLayer, mode]);
  const highlightDistrict = districtCode;
  const topOpt = useMemo(() => districtRankingOption(ranking.byDistrict, activeList, highlightDistrict, mode), [ranking.byDistrict, activeList.join(), highlightDistrict, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const covOpt = useMemo(() => coverageOption(summary.coverage, area ? shortLabel : null, mode), [summary.coverage, area, shortLabel, mode]);
  const indOpt = useMemo(() => industryOption(industries ?? [], mode), [industries, mode]);
  const basketHere = useMemo(() => basketInArea(foodBasket, area), [foodBasket, area]);
  const cropOpt = useMemo(() => cropsOption(basketHere, null, mode), [basketHere, mode]);
  // Records of one layer in the current area.
  const countOf = (s: LayerStats | undefined) => {
    if (!s) return 0;
    if (!scope) return [...s.byDistrict.values()].reduce((a, b) => a + b, 0);
    if (scope.counts) return scope.counts.get(s.key) ?? 0;
    return scope.districtIds.reduce((a, id) => a + (s.byDistrict.get(id) ?? 0), 0);
  };
  const fdaCount = stats.find((s) => s.key === 'fda-industries');
  const employees = (industries ?? []).reduce((a, r) => a + (Number(r.employee) || 0), 0);
  const tvetCount = countOf(stats.find((s) => s.key === 'tvet-schools'));
  const uniCount = countOf(stats.find((s) => s.key === 'universities'));
  // Youth living in the area (known per district, so not below district level), for the rate per 10,000 youth.
  const areaYouth = !area ? districts.reduce((a, d) => a + (d.total || 0), 0)
    : area.level === 'province' || area.level === 'district'
      ? districts.filter((d) => area.districtIds.includes(d.id)).reduce((a, d) => a + (d.total || 0), 0)
      : null;
  const rate = areaYouth ? (summary.total / areaYouth) * PER_YOUTH : null;
  // Category mix; with one category picked, the mix of its layers instead.
  const mixByLayer = activeList.length === 1;
  const mix = mixByLayer
    ? summary.byLayer.map((l, i) => ({ key: l.key, name: l.title, value: l.count, color: shade(SECTOR_COLORS[l.sector][mode], i) }))
    : summary.bySector.map((s) => ({ key: s.id, name: sectorLabel(s.id), value: s.count, color: SECTOR_COLORS[s.id][mode] }));
  const lead = [...mix].sort((a, b) => b.value - a.value).find((m) => m.value > 0);
  // Records per layer in the current area, for the map's filter panel.
  const layerCounts = useMemo(
    () => new Map(stats.filter((s) => s.status === 'ok').map((s) => [s.key, countOf(s)])),
    [stats, scope], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const pickByName = (name: string) => {
    const d = districts.find((x) => x.name === name);
    if (d) setArea(d.id === areaCode ? null : d.id);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">Economic Opportunity Mapping</h1>
          <p className="mt-0.5 text-[13px] text-muted sm:text-sm">Existing economic activity by category, from province down to village.</p>
        </div>
        <AreaPicker code={areaCode} onChange={setArea} districts={districts} units={units} unitsFailed={unitsFailed} />
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <KpiCard accent loading={loading} icon={<MapPinned size={13} />} label={`Mapped opportunities · ${shortLabel}`} value={fmt(summary.total)}
          sub={rate !== null ? `${fmtDensity(rate)} per 10,000 youth · ${fmt(areaYouth!)} youth` : scopeLabel}
          title={`Sites mapped for the categories shown${layerShown(filter, 'bralirwa') ? '' : ' (Bralirwa selling points hidden)'}. The rate uses the youth (16–30) population.`} />
        <KpiCard loading={loading} icon={<PieChart size={13} />} label={mixByLayer ? `Layer mix · ${sectorLabel(activeList[0])}` : 'Category mix'}
          value={lead ? `${lead.name}` : '—'}
          sub={lead ? `${pct(lead.value, summary.total)} of mapped opportunities · ${mix.filter((m) => m.value > 0).length} ${mixByLayer ? 'layers' : 'categories'} with data` : 'Nothing mapped here'}
          footer={<ShareBar parts={mix} label={`Share of mapped opportunities by ${mixByLayer ? 'layer' : 'category'}`} />} />
        <KpiCard loading={loading} icon={<GraduationCap size={13} />} label="Skills & training" value={fmt(tvetCount + uniCount)}
          sub={`${fmt(tvetCount)} TVET schools · ${fmt(uniCount)} universities & colleges`}
          title="TVET schools (school category TVET) and higher-education institutions, from Education Facilities." />
        <KpiCard loading={loading || industries === null} icon={<Briefcase size={13} />} label="Jobs reported" value={fmt(employees)}
          sub={`Declared by ${fmt(countOf(fdaCount))} FDA-registered food & beverage firms`}
          title="The only employment figures in the data: employees declared by firms in the FDA register. Other layers record locations, not jobs." />
      </div>

      <SectorChips active={active} onSelect={(id, add) => setFilter((f) => (add ? toggleSector(f, id) : selectSector(f, id)))} onAll={() => setFilter(defaultFilter())} hiddenLayers={hidden}
        onToggleLayer={(k) => setFilter((f) => toggleLayer(f, k))} failed={summary.failed} counts={chipCounts} updatedDate={foodBasket?.updated} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)]">
          <div className="flex h-full min-h-[440px] flex-col gap-2 sm:min-h-[480px]">
            <p className="text-xs text-muted">Click a cluster to zoom in, a point for details, or a district to filter.</p>
            <div className="flex-1">
              <EconomyMap filter={filter} onFilter={setFilter} area={area} areaRings={areaData.rings} onSelect={setArea} mode={mode}
                foodBasket={foodBasket} whereCtx={whereCtx}
                sectorCounts={chipCounts} layerCounts={layerCounts} shownTotal={summary.total} scopeTotal={allCategories.total} scopeLabel={scopeLabel} />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <ChartCard title="Opportunities by category" subtitle={scopeLabel} loading={loading}>
            <EChart option={sectorOpt} height={Math.max(120, summary.bySector.length * 30 + 10)} label={`Mapped opportunities by category, ${scopeLabel}`} />
          </ChartCard>

          <ChartCard title="Opportunities per district"
            subtitle={`${provinceName ? `All districts in ${provinceName}` : 'All 30 districts'}, most mapped first · click to filter`} loading={districtsLoading || statsLoading}>
            <EChart option={topOpt} height={Math.max(160, ranking.byDistrict.length * 22 + 10)} label="Mapped opportunities per district, by category" onClick={pickByName} />
          </ChartCard>

          <ChartCard title="Opportunities" subtitle={scopeLabel} loading={loading}>
            <EChart option={layerOpt} height={Math.max(140, summary.byLayer.length * 24 + 10)} label={`Mapped opportunities, ${scopeLabel}`} />
          </ChartCard>

          {active.has('industry') && (
            <ChartCard title="Food & beverage industries" subtitle={`By FDA category · ${scopeLabel}`} loading={industries === null}>
              {industries && industries.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">No FDA-registered industries mapped in {shortLabel}.</p>
              ) : (
                <EChart option={indOpt} height={230} label={`Food and beverage industries by category, ${scopeLabel}`} />
              )}
            </ChartCard>
          )}

          {active.has('agriculture') && !hidden.has('food-basket') && foodBasket && (
            <ChartCard title="Food basket crops" subtitle={`Sites growing each crop, by season · ${scopeLabel}`}>
              {basketHere.length ? (
                <EChart option={cropOpt} height={260} label={`Most common food basket crops by season, ${scopeLabel}`} />
              ) : (
                <p className="py-6 text-center text-sm text-muted">No food basket sites mapped in {shortLabel}.</p>
              )}
            </ChartCard>
          )}

          <ChartCard title="Data coverage" subtitle="How many of the 30 districts each layer has records for" loading={loading}
            action={<span title="Several layers were collected mainly in Kigali. A short bar means the layer is incomplete, not that an area lacks opportunities." className="text-muted"><Info size={15} aria-hidden /></span>}>
            <EChart option={covOpt} height={Math.max(160, summary.coverage.length * 24 + 10)} label="Number of districts covered by each layer" />
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
