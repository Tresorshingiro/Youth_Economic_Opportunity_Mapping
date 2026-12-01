import { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import EChart from '../components/EChart';
import Segmented from '../components/Segmented';
import SectorChips from '../components/SectorChips';
import { ChartCard, FilterPill, KpiCard } from '../components/Cards';
import { coverageOption, cropsOption, foodBasketByDistrictOption, industryOption, layerOption, sectorOption, topDistrictsOption } from '../charts/economyCharts';
import { LAYERS, PENDING_SECTORS, SECTORS, layerWhere, type SectorId, type WhereContext } from '../config/sectors';
import { aggregate } from '../data/economy';
import { useDistricts } from '../hooks/useDistricts';
import { useDistrictSelection } from '../hooks/useDistrictSelection';
import { useLayerStats } from '../hooks/useLayerStats';
import { AuthExpiredError, SERVICES, queryAll } from '../lib/api';
import { fmt } from '../lib/format';
import { useTheme } from '../theme';
import EconomyMap, { type EconomyView } from '../maps/EconomyMap';

const FDA_LAYER = `${SERVICES.opportunities}/4`;
const FDA_DEF = LAYERS.find((l) => l.key === 'fda-industries')!;
const SECTOR_OF = new Map<string, SectorId>(LAYERS.map((l) => [l.key, l.sector]));

export default function EconomyPage() {
  const { mode } = useTheme();
  const { districts, loading: districtsLoading } = useDistricts();
  const { stats, pointIds, foodBasket, loading: statsLoading } = useLayerStats();
  const [selected, select] = useDistrictSelection();
  const [active, setActive] = useState<Set<SectorId>>(() => new Set(SECTORS.filter((s) => s.defaultOn).map((s) => s.id)));
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [view, setView] = useState<EconomyView>('points');
  const [industries, setIndustries] = useState<{ category: unknown; employee: unknown }[] | null>(null);
  const loading = districtsLoading || statsLoading;
  const districtNames = useMemo(() => new Map(districts.map((d) => [d.id, d.name])), [districts]);
  const whereCtx = useMemo<WhereContext>(() => ({ names: districtNames, pointIds }), [districtNames, pointIds]);

  const toggle = <T,>(set: Set<T>, v: T) => {
    const next = new Set(set);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    return next;
  };

  // FDA categories and employees for the current district.
  useEffect(() => {
    let live = true;
    setIndustries(null);
    // FDA records carry a district name only; wait for the names before filtering by district.
    if (selected && !whereCtx.names.size) return;
    queryAll(FDA_LAYER, layerWhere(FDA_DEF, selected, whereCtx), 'category,employee')
      .then((rows) => live && setIndustries(rows as { category: unknown; employee: unknown }[]))
      .catch((e) => live && !(e instanceof AuthExpiredError) && setIndustries([]));
    return () => {
      live = false;
    };
  }, [selected, whereCtx]);

  const summary = useMemo(() => aggregate(stats, active, selected, districts, hidden), [stats, active, selected, districts, hidden]);
  const national = useMemo(() => aggregate(stats, active, null, districts, hidden), [stats, active, districts, hidden]);
  const allSectors = useMemo(() => aggregate(stats, new Set(SECTORS.map((s) => s.id)), selected, districts), [stats, selected, districts]);
  const sel = districts.find((d) => d.id === selected) ?? null;
  const scopeLabel = sel?.name ?? 'Rwanda';

  const chipCounts = useMemo(() => Object.fromEntries(allSectors.bySector.map((s) => [s.id, s.count])) as Partial<Record<SectorId, number>>, [allSectors]);
  // Every district's count for the active layers (topDistricts stops at ten).
  const densityCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of districts) {
      let n = 0;
      for (const s of stats) {
        const sector = SECTOR_OF.get(s.key);
        if (s.status === 'ok' && !hidden.has(s.key) && sector && active.has(sector)) n += s.byDistrict.get(d.id) ?? 0;
      }
      m.set(d.id, n);
    }
    return m;
  }, [stats, active, hidden, districts]);

  const activeList = SECTORS.filter((s) => active.has(s.id)).map((s) => s.id);
  const sectorOpt = useMemo(() => sectorOption(summary.bySector, mode), [summary.bySector, mode]);
  const layerOpt = useMemo(() => layerOption(summary.byLayer, mode), [summary.byLayer, mode]);
  const topOpt = useMemo(() => topDistrictsOption(national.topDistricts, activeList, selected, mode), [national.topDistricts, activeList.join(), selected, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const covOpt = useMemo(() => coverageOption(summary.coverage, sel?.name ?? null, mode), [summary.coverage, sel, mode]);
  const indOpt = useMemo(() => industryOption(industries ?? [], mode), [industries, mode]);
  const cropOpt = useMemo(() => cropsOption(foodBasket?.features ?? [], selected, mode), [foodBasket, selected, mode]);
  const basketOpt = useMemo(() => foodBasketByDistrictOption(foodBasket?.features ?? [], districtNames, selected, mode), [foodBasket, districtNames, selected, mode]);

  const fdaCount = stats.find((s) => s.key === 'fda-industries');
  const banks = stats.find((s) => s.key === 'banks');
  const countOf = (s: typeof banks) => (s ? (selected ? (s.byDistrict.get(selected) ?? 0) : [...s.byDistrict.values()].reduce((a, b) => a + b, 0)) : 0);
  const employees = (industries ?? []).reduce((a, r) => a + (Number(r.employee) || 0), 0);
  const sectorsWithData = summary.bySector.filter((s) => s.count > 0).length;

  const pickByName = (name: string) => {
    const d = districts.find((x) => x.name === name);
    if (d) select(d.id === selected ? null : d.id);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Economic Opportunity Mapping</h1>
          <p className="mt-0.5 text-sm text-muted">Existing economic activity by sector and district, from GeoHub.</p>
        </div>
        {sel && <FilterPill label={sel.name} onClear={() => select(null)} />}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard accent loading={loading} label={`Mapped opportunities · ${scopeLabel}`} value={fmt(summary.total)}
          sub={active.has('beverage') ? 'Including beverage retail' : 'Excluding beverage retail'} />
        <KpiCard loading={loading} label="Sectors with data" value={`${sectorsWithData} of ${SECTORS.length}`} sub={`${PENDING_SECTORS.length} more pending publication`} />
        <KpiCard loading={loading || industries === null} label="Food & beverage industries" value={fmt(countOf(fdaCount))}
          sub={industries ? `${fmt(employees)} employees reported` : ''} />
        <KpiCard loading={loading} label="Bank branches" value={fmt(countOf(banks))} sub={selected ? scopeLabel : `In ${banks ? [...banks.byDistrict.values()].filter((n) => n > 0).length : 0} of ${districts.length} districts`} />
      </div>

      <SectorChips active={active} onToggle={(id) => setActive((a) => toggle(a, id))} hiddenLayers={hidden}
        onToggleLayer={(k) => setHidden((h) => toggle(h, k))} failed={summary.failed} counts={chipCounts} snapshotDate={foodBasket?.generatedFrom} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-20 xl:h-[calc(100vh-6.5rem)]">
          <div className="flex h-full min-h-[480px] flex-col gap-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted">Click a point for details, or a district to filter.</p>
              <Segmented label="Map view" value={view} onChange={setView}
                options={[{ value: 'points', label: 'Points' }, { value: 'density', label: 'Density' }]} />
            </div>
            <div className="flex-1">
              <EconomyMap active={active} hiddenLayers={hidden} selected={selected} onSelect={select} mode={mode} view={view}
                foodBasket={foodBasket} densityCounts={densityCounts} whereCtx={whereCtx} />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <ChartCard title="Opportunities by sector" subtitle={scopeLabel} loading={loading}>
            <EChart option={sectorOpt} height={Math.max(120, summary.bySector.length * 30 + 10)} label={`Mapped opportunities by sector, ${scopeLabel}`} />
          </ChartCard>

          <ChartCard title="Top districts" subtitle="Ten districts with the most mapped activity · click to filter" loading={loading}>
            <EChart option={topOpt} height={Math.max(160, national.topDistricts.length * 26 + 10)} label="Top districts by mapped opportunities, by sector" onClick={pickByName} />
          </ChartCard>

          <ChartCard title="Opportunities by layer" subtitle={scopeLabel} loading={loading}>
            <EChart option={layerOpt} height={Math.max(140, summary.byLayer.length * 24 + 10)} label={`Mapped opportunities by layer, ${scopeLabel}`} />
          </ChartCard>

          {active.has('industry') && (
            <ChartCard title="Food & beverage industries" subtitle={`By FDA category · ${scopeLabel}`} loading={industries === null}>
              {industries && industries.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">No FDA-registered industries mapped in {scopeLabel}.</p>
              ) : (
                <EChart option={indOpt} height={230} label={`Food and beverage industries by category, ${scopeLabel}`} />
              )}
            </ChartCard>
          )}

          {active.has('agriculture') && !hidden.has('food-basket') && foodBasket && (
            <ChartCard title="Food basket sites by district" subtitle={`Sites and hectares · snapshot ${foodBasket.generatedFrom ?? ''} · click to filter`}>
              <EChart option={basketOpt} height={Math.max(220, districtNames.size * 20 + 10)} label="Food basket sites and hectares per district" onClick={pickByName} />
            </ChartCard>
          )}

          {active.has('agriculture') && !hidden.has('food-basket') && foodBasket && (
            <ChartCard title="Food basket crops" subtitle={`Sites growing each crop, by season · ${scopeLabel} · snapshot ${foodBasket.generatedFrom ?? ''}`}>
              <EChart option={cropOpt} height={260} label={`Most common food basket crops by season, ${scopeLabel}`} />
            </ChartCard>
          )}

          <ChartCard title="Data coverage" subtitle="How many of the 30 districts each layer has records for" loading={loading}
            action={<span title="Several layers were collected mainly in Kigali. A short bar means the layer is incomplete, not that a district lacks opportunities." className="text-muted"><Info size={15} aria-hidden /></span>}>
            <EChart option={covOpt} height={Math.max(160, summary.coverage.length * 24 + 10)} label="Number of districts covered by each layer" />
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
