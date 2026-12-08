import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Award, Info, MapPinned, TrendingDown, TrendingUp } from 'lucide-react';
import EChart from '../components/EChart';
import { ChartCard, KpiCard, ShareBar } from '../components/Cards';
import Segmented from '../components/Segmented';
import DistrictTable from '../components/DistrictTable';
import FlagshipList from '../components/FlagshipList';
import { breakdownOption, layerStackOption } from '../charts/gapCharts';
import type { ExtraColumn } from '../components/DistrictTable';
import { SEEKER_LABELS, SEEKER_SHORT, fetchJobSeekers, seekerSectorOf, type DistrictSeekers } from '../data/jobSeekers';
import { GOV_PROJECT_FIELDS, byMinistry, parseGovProjects, projectsInArea, type GovProject } from '../data/govProjects';
import { fileName } from '../lib/exportImage';
import { cropHectaresOption, fmtHa, foodBasketTreemapOption, industryOption } from '../charts/economyCharts';
import { hectaresByDistrict, siteHa } from '../data/foodBasket';
import { EXTRA_SERVICES, LAYERS, layerPath, sectorLabel, type SectorId, type WhereContext } from '../config/sectors';
import { COFFEE_TREE_FIELDS, coffeeTreesFor, parseCoffeeTrees, type SectorTrees } from '../data/coffeeTrees';
import { mirrorOption, rankOption } from '../charts/districtCharts';
import { areaLabel, areaShortLabel, PROVINCES, type Area } from '../data/area';
import type { LayerStats } from '../data/economy';
import { densityValues, fmtDensity, type DensityMeasure } from '../data/density';
import { categoryCounts, districtRates, PER } from '../data/gaps';
import { defaultFilter, selectSector, type SectorFilter } from '../data/sectorFilter';
import { flagshipsInArea, located, type FlagshipSet } from '../data/flagships';
import { coopsInArea, summarizeCoops, type CoopSet } from '../data/cooperatives';
import { SEX_COLORS, donut } from '../charts/youthCharts';
import { categoryHues, layerStyle } from '../maps/layerStyle';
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

/** Job seekers' colour on every tab: tiles and the left side of the mirror bars. */
const SEEKER_COLOR = '#0f766e';
const SEEKERS_NOTE = 'Job seekers: unemployed people registered in their village by MIFOTRA (Ministry of Public Service and Labour), by the sectors they would work in; youth are 16–30. One person can name several sectors, so a job seeker can count under several categories. A register of who signed up, not an unemployment rate. Below district level the whole district\'s figure is shown.';

const PARKS_DEF =LAYERS.find((l) => l.key === 'industrial-parks')!;
/** Ministry colours on the On-going projects tab, in a fixed order (most projects first). */
const MINISTRY_HUES = ['#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#db2777', '#0e7490', '#dc2626', '#64748b', '#a16207'];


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
  // Industrial parks and zones (a few areas): read all once, placed in their district by name.
  useEffect(() => {
    if (cat !== 'industry' || parks) return;
    let live = true;
    queryAll(layerPath(PARKS_DEF), '1=1', 'name,detail_lu2,area_ha,district')
      .then((r) => live && setParks(r))
      .catch((e) => live && !(e instanceof AuthExpiredError) && setParks([]));
    return () => {
      live = false;
    };
  }, [cat, parks]);
  const parkHa = useMemo(() => {
    const idOf = new Map(districts.map((d) => [d.name.trim().toUpperCase(), d.id]));
    const m = new Map<string, { n: number; ha: number }>();
    for (const p of parks ?? []) {
      const id = idOf.get(String(p.district ?? '').trim().toUpperCase());
      if (!id) continue;
      const e = m.get(id) ?? { n: 0, ha: 0 };
      e.n += 1;
      e.ha += Number(p.area_ha) || 0;
      m.set(id, e);
    }
    return m;
  }, [parks, districts]);

  // Government projects (On-going projects tab): read once, one entry per project with the districts it runs in.
  const [govProjects, setGovProjects] = useState<GovProject[] | null>(null);
  useEffect(() => {
    if (cat !== 'projects' || govProjects || !districts.length) return;
    let live = true;
    queryAll(`${EXTRA_SERVICES.govProjects}/20`, '1=1', GOV_PROJECT_FIELDS)
      .then((r) => live && setGovProjects(parseGovProjects(r, new Map(districts.map((d) => [d.id, d.name])))))
      .catch((e) => live && !(e instanceof AuthExpiredError) && setGovProjects([]));
    return () => {
      live = false;
    };
  }, [cat, govProjects, districts]);
  const projectsHere = useMemo(() => projectsInArea(govProjects ?? [], area), [govProjects, area]);
  const ministries = useMemo(() => byMinistry(projectsHere), [projectsHere]);
  // A ministry (pie) or one project (list) picked: the map shows only its points.
  const [projectPick, setProjectPick] = useState<{ kind: 'ministry' | 'project'; value: string } | null>(null);
  useEffect(() => setProjectPick(null), [area?.code]);
  const pickProject = (kind: 'ministry' | 'project', value: string) =>
    setProjectPick((p) => (p && p.kind === kind && p.value === value ? null : { kind, value }));
  const ministryOpt = useMemo(() => donut(mode, ministries.map((m, i) => ({ name: m.ministry, value: m.count, color: MINISTRY_HUES[i % MINISTRY_HUES.length] })),
    'projects', projectPick?.kind === 'ministry' ? projectPick.value : null), [ministries, mode, projectPick]);
  const [projectQuery, setProjectQuery] = useState('');

  // Registered unemployed job seekers per district (village register), for the categories the register has a sector for.
  const seekerKey = seekerSectorOf(cat);
  const [seekers, setSeekers] = useState<Map<string, DistrictSeekers> | null>(null);
  const [seekersFailed, setSeekersFailed] = useState(false);
  useEffect(() => {
    if (!seekerKey || seekers) return;
    let live = true;
    fetchJobSeekers()
      .then((m) => live && setSeekers(m))
      .catch((e) => live && !(e instanceof AuthExpiredError) && setSeekersFailed(true));
    return () => {
      live = false;
    };
  }, [seekerKey, seekers]);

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
  // Each sub-category's sites per district (layers that loaded and are counted).
  const layerByDistrict = (key: string) => stats.find((s) => s.key === key && s.status === 'ok')?.byDistrict;
  const stacked = counted.length > 1 && cat !== 'industry';
  const stackOpt = useMemo(() => (stacked ? layerStackOption(
    scopeDistricts.map((d) => ({ id: d.id, name: d.name, province: d.province, byLayer: Object.fromEntries(counted.map((l) => [l.key, layerByDistrict(l.key)?.get(d.id) ?? 0])) })),
    counted.map((l) => ({ key: l.key, title: l.title, color: layerStyle(l, mode, true).color })), districtCode, mode,
  ) : {}), [stacked, scopeDistricts, stats, districtCode, mode, counted.map((l) => l.key).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // Industry: park area and food & beverage industries per district.
  const parkHaOpt = useMemo(() => (cat === 'industry' ? rankOption(
    scopeDistricts.filter((d) => (parkHa.get(d.id)?.ha ?? 0) > 0).map((d) => ({ id: d.id, name: d.name, province: d.province, value: parkHa.get(d.id)!.ha,
      extra: [['Parks & zones', fmt(parkHa.get(d.id)!.n)]] as [string, string][] })),
    districtCode, mode, { name: 'Park area', color, show: (v) => `${fmt(Math.round(v))} ha` },
  ) : {}), [cat, scopeDistricts, parkHa, districtCode, mode, color]);
  const parkDistricts = scopeDistricts.filter((d) => (parkHa.get(d.id)?.ha ?? 0) > 0).length;
  const fdaDef = counted.find((l) => l.key === 'fda-industries');
  const fdaOpt = useMemo(() => (cat === 'industry' && fdaDef ? rankOption(
    scopeDistricts.map((d) => ({ id: d.id, name: d.name, province: d.province, value: layerByDistrict(fdaDef.key)?.get(d.id) ?? 0 })),
    districtCode, mode, { name: 'Food & beverage industries', color: layerStyle(fdaDef, mode, true).color, show: (v) => fmt(v) },
  ) : {}), [cat, fdaDef, scopeDistricts, stats, districtCode, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const basketDef = counted.find((l) => l.key === 'food-basket');
  const basketCountOpt = useMemo(() => (cat === 'agriculture' && basketDef ? rankOption(
    scopeDistricts.map((d) => ({ id: d.id, name: d.name, province: d.province, value: layerByDistrict(basketDef.key)?.get(d.id) ?? 0 })),
    districtCode, mode, { name: 'Food basket sites', color: layerStyle(basketDef, mode, true).color, show: (v) => fmt(v) },
  ) : {}), [cat, basketDef, scopeDistricts, stats, districtCode, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Job seekers in the picked area (a district's figure below district level).
  const scopeIds = area ? area.districtIds : districts.map((d) => d.id);
  const seekerOf = (id: string) => (seekerKey ? seekers?.get(id)?.sector[seekerKey] : undefined);
  const seekersHere = seekers && seekerKey ? scopeIds.reduce((a, id) => {
    const s = seekers.get(id);
    const own = seekerOf(id);
    return s ? { youth: a.youth + (own?.youth ?? 0), all: a.all + (own?.all ?? 0), youthSeekers: a.youthSeekers + s.youth } : a;
  }, { youth: 0, all: 0, youthSeekers: 0 }) : null;
  const seekersWholeDistrict = !!area && area.level !== 'province' && area.level !== 'district';
  // The summary tile: youth job seekers naming this category's sector, from MIFOTRA.
  const seekerTile = seekerKey ? {
    label: `Youth job seekers in ${SEEKER_SHORT[seekerKey]} (MIFOTRA)`,
    value: seekersHere ? fmt(seekersHere.youth) : seekersFailed ? '—' : '…',
    sub: seekersHere ? `${pct(seekersHere.youth, seekersHere.youthSeekers)} of youth job seekers · ${fmt(seekersHere.all)} of all ages${seekersWholeDistrict ? ' · whole district' : ''}`
      : seekersFailed ? 'Could not be loaded' : 'Loading',
    color: SEEKER_COLOR,
  } : null;
  const siteNoun = cat === 'mining' ? 'Mining sites' : cat === 'finance' ? 'Banks & SACCOs' : `${label} sites`;
  // Sites per district, most first (no rate per 10,000 youth).
  const sitesOpt = useMemo(() => rankOption(
    rows.map((r) => ({ id: r.id, name: r.name, province: r.province, value: r.count })),
    districtCode, mode, { name: siteNoun, color, show: (v) => fmt(v) },
  ), [rows, districtCode, mode, color, siteNoun]);
  // Youth job seekers naming this category's sector, per district, beside the sites mapped there.
  const seekerRows = seekers && seekerKey ? scopeDistricts.flatMap((d) => {
    const s = seekers.get(d.id);
    const own = seekerOf(d.id);
    if (!s || !own) return [];
    return [{
      id: d.id, name: d.name, province: d.province, left: own.youth, right: counts.get(d.id) ?? 0,
      extra: [
        ['All-age job seekers', fmt(own.all)],
        ['Share of the district\'s youth job seekers', pct(own.youth, s.youth)],
      ] as [string, string][],
    }];
  }) : [];
  // Mirror bars: job seekers grow left, the category's sites grow right, each on its own scale.
  const seekerOpt = useMemo(() => (seekerKey && seekerRows.length ? mirrorOption(seekerRows, districtCode, mode, {
    left: { name: 'Youth job seekers (MIFOTRA)', color: SEEKER_COLOR },
    right: { name: siteNoun, color },
    footnote: 'job seekers: MIFOTRA village register',
  }) : {}), [seekers, seekerKey, scopeDistricts, districtCode, mode, counts, color, label]); // eslint-disable-line react-hooks/exhaustive-deps

  // The district table: the sub-categories' sites when there are several, and the category's own figures.
  const tableExtra: ExtraColumn[] = [
    ...(counted.length > 1 ? counted.map((l) => ({ key: l.key, label: l.title, value: (id: string) => layerByDistrict(l.key)?.get(id) ?? 0 })) : []),
    ...(cat === 'industry' ? [{ key: 'park-ha', label: 'Park area (ha)', value: (id: string) => (parks ? Math.round(parkHa.get(id)?.ha ?? 0) : null) }] : []),
    ...(seekerKey ? [
      { key: 'seek-youth', label: `Youth job seekers (${SEEKER_SHORT[seekerKey]}, MIFOTRA)`, value: (id: string) => seekerOf(id)?.youth ?? null },
      { key: 'seek-all', label: `All-age job seekers (${SEEKER_SHORT[seekerKey]}, MIFOTRA)`, value: (id: string) => seekerOf(id)?.all ?? null },
    ] : []),
  ];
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
  const flagshipsHere = useMemo(() => (cat === 'projects' ? flagshipsInArea(flagships?.sites ?? [], area) : []), [cat, flagships, area]);
  const flagshipsUnlocated = cat === 'projects' && !area ? (flagships?.sites ?? []).filter((s) => located(s) === 'none') : [];
  const coopsHere = useMemo(
    () => (cat === 'agriculture' && cooperatives ? coopsInArea(cooperatives.coops, area, areaData.rings) : []),
    [cat, cooperatives, area, areaData.rings],
  );
  const coopSum = useMemo(() => summarizeCoops(coopsHere), [coopsHere]);
  const coopTop = useMemo(() => [...coopsHere].filter((c) => c.members !== null).sort((a, b) => b.members! - a.members!).slice(0, 5), [coopsHere]);
  // The first chart: the category's sub-categories (its layers) as shares of what is mapped here, in the map's
  // colours. A category with one layer shows its own breakdown instead (minerals for mining), where it has one.
  const single = counted.length < 2;
  const subGroup = single ? detail.groups[0] : undefined;
  const subSlices = useMemo(() => {
    if (!single) {
      return counted.map((l) => ({ name: l.title, value: byLayer.get(l.key) ?? 0, color: layerStyle(l, mode, true).color }))
        .filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
    }
    const rows = subGroup?.rows.filter((r) => r.count > 0) ?? [];
    const hues = categoryHues(cat, mode);
    // Seven slices at most: the rest join "Other".
    const top = rows.length > 7 ? rows.slice(0, 6) : rows;
    const rest = rows.slice(top.length).reduce((a, r) => a + r.count, 0);
    return [...top.map((r, i) => ({ name: r.value || 'Not recorded', value: r.count, color: hues[i % hues.length] })),
      ...(rest ? [{ name: 'Other', value: rest, color: '#94a3b8' }] : [])];
  }, [single, counted.map((l) => l.key).join(), byLayer, subGroup, cat, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  // A slice click shows that sub-category alone on the map; clicking it again shows them all. Layers are
  // switched with the map's own filter; a breakdown value (a mineral) narrows its layer's records.
  const [pickedValues, setPickedValues] = useState<{ name: string; values: string[] } | null>(null);
  useEffect(() => setPickedValues(null), [area?.code]);
  const shownLayers = counted.filter((l) => !filter.hidden.has(l.key));
  const pickedSlice = single ? pickedValues?.name ?? null
    : counted.length > 1 && shownLayers.length === 1 && filter.active.has(cat) ? shownLayers[0].title : null;
  const pickSlice = (name: string) => {
    if (name === pickedSlice) {
      if (single) setPickedValues(null);
      else setFilter(selectSector(defaultFilter(), cat));
      return;
    }
    if (!single) {
      const def = counted.find((l) => l.title === name);
      if (def) setFilter({ active: new Set([cat]), hidden: new Set(layers.filter((l) => l.key !== def.key).map((l) => l.key)) });
      return;
    }
    const rows = subGroup?.rows.filter((r) => r.count > 0) ?? [];
    const shown = new Set(subSlices.map((d) => d.name));
    const values = name === 'Other'
      ? rows.filter((r) => !shown.has(r.value || 'Not recorded')).map((r) => r.value)
      : [name === 'Not recorded' ? '' : name];
    setPickedValues({ name, values });
  };
  const fieldFilter = projectPick ? { layer: 'gov-projects', field: projectPick.kind === 'ministry' ? 'ministry' : 'project_name', values: [projectPick.value] }
    : single && subGroup && pickedValues ? { layer: subGroup.layer, field: subGroup.field, values: pickedValues.values } : null;
  const subOpt = useMemo(() => donut(mode, subSlices, 'sites', pickedSlice), [subSlices, mode, pickedSlice]);
  const showSub = !single || !!subGroup || detail.loading;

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
        {/* Pinned under the top bar and the page's area filter. */}
        <div className="xl:sticky xl:top-32 xl:h-[calc(100vh-9.5rem)]">
        <div className="flex h-full min-h-[440px] flex-col gap-2 sm:min-h-[500px] print:min-h-[420px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">{view === 'districts'
              ? `Districts shaded by ${label.toLowerCase()} sites${measure === 'perYouth' ? ' per 10,000 youth' : ''}. Click a district to pick it.`
              : area && area.level !== 'province'
                ? 'Click a cluster to zoom in, or a point for details.'
                : 'Sites are grouped per district: zoom in, or click a district\'s circle, to see where they are.'}</p>
            <Segmented label="Map view" value={view} onChange={setView}
              options={[{ value: 'sites', label: 'Sites' }, { value: 'districts', label: 'Distribution' }]} />
          </div>
          <div className="flex-1">
            <EconomyMap filter={filter} onFilter={setFilter} area={area} areaRings={areaData.rings} onSelect={onPickArea} mode={mode}
              foodBasket={foodBasket} flagships={flagships} cooperatives={cooperatives} whereCtx={whereCtx} sectorCounts={{ [cat]: sites }} layerCounts={byLayer}
              colorBy="layer"
              shownTotal={sites} scopeTotal={sites} scopeLabel={scopeLabel} density={density} fieldFilter={fieldFilter} stats={stats} />
          </div>
        </div>
        </div>

        {/* Every chart in one column beside the map, which stays in view while they scroll. */}
        <div className="min-w-0 space-y-4">
        {cat === 'industry' && (
          <ChartCard title={`${label} at a glance`} subtitle={`${scopeLabel} · click a figure to show it alone on the map`} loading={loading}>
            <StatTiles items={[...counted.map((l) => ({
              label: l.title,
              value: fmt(byLayer.get(l.key) ?? 0),
              sub: l.key === 'industrial-parks'
                ? (parks ? `${fmt(Math.round(scopeIds.reduce((a, id) => a + (parkHa.get(id)?.ha ?? 0), 0)))} ha in all` : 'Area loading')
                : 'Registered with the FDA',
              color: layerStyle(l, mode, true).color,
              active: pickedSlice === l.title,
              onClick: () => pickSlice(l.title),
            })), ...(seekerTile ? [seekerTile] : [])]} />
          </ChartCard>
        )}
        {cat !== 'industry' && cat !== 'projects' && (
          <ChartCard title={`${label} at a glance`} subtitle={`${scopeLabel}${seekerKey ? ' · job seekers from MIFOTRA' : ''}`} loading={loading}
            action={seekerKey ? <span title={SEEKERS_NOTE} className="text-muted"><Info size={15} aria-hidden /></span> : undefined}>
            <StatTiles items={[
              {
                label: siteNoun,
                value: fmt(sites),
                sub: !loading && sites === 0 ? `None mapped in ${shortLabel}`
                  : cat === 'mining' && subGroup ? `${fmt(subGroup.rows.filter((r) => r.count > 0).length)} minerals recorded`
                  : counted.length > 1 ? `${fmt(subSlices.length)} of ${counted.length} types mapped here`
                    : counted[0]?.title ?? 'Sites mapped',
                color,
              },
              seekerTile ?? { label: 'Job seekers (MIFOTRA)', value: '—', sub: `No matching sector in the MIFOTRA register` },
            ]} />
          </ChartCard>
        )}
        {cat === 'projects' && (
          <ChartCard title={`${label} at a glance`} subtitle={scopeLabel} loading={loading || govProjects === null}
            action={<span title="Government projects: one entry per project, in the districts it runs in, from the Government_Project layer. Youth agri flagship sites: the youth agriculture flagship table." className="text-muted"><Info size={15} aria-hidden /></span>}>
            <StatTiles items={[
              {
                label: 'Government projects', value: fmt(projectsHere.length),
                sub: `${fmt(ministries.length)} ministries${!area && projectsHere.some((p) => p.national) ? ` · ${fmt(projectsHere.filter((p) => p.national && !p.districts.length).length)} national, no district` : area && area.level !== 'province' && area.level !== 'district' ? ' · in the whole district' : ''}`,
                color: SECTOR_COLORS.projects[mode],
              },
              ...counted.filter((l) => l.key === 'flagships').map((l) => ({ label: l.title, value: fmt(byLayer.get(l.key) ?? 0), sub: 'Youth agriculture', color: layerStyle(l, mode, true).color })),
            ]} />
          </ChartCard>
        )}
        {cat === 'projects' && (
          <ChartCard title="Government projects by ministry" loading={govProjects === null}
            subtitle={`${fmt(projectsHere.length)} projects · ${scopeLabel} · click a ministry to show its projects alone on the map`}>
            {ministries.length ? (
              <>
                <EChart option={ministryOpt} height={Math.max(200, ministries.length * 24 + 40)} label={`Government projects by ministry, ${scopeLabel}`} onClick={(name) => pickProject('ministry', name)} />
                <ul className="sr-only">{ministries.map((m) => <li key={m.ministry}>{m.ministry}: {fmt(m.count)}</li>)}</ul>
              </>
            ) : <p className="py-6 text-center text-sm text-muted">No government project recorded in {shortLabel}.</p>}
          </ChartCard>
        )}
        {showSub && cat !== 'industry' && cat !== 'projects' && (
          <ChartCard title={single ? subGroup?.title ?? `${label} by type` : `${label} by sub-category`}
            subtitle={`Share of the ${fmt(subSlices.reduce((a, d) => a + d.value, 0))} sites mapped · ${scopeLabel} · click a slice to show it alone on the map`}
            loading={single ? detail.loading : loading}
            action={layers.some((l) => l.defaultHidden) ? (
              <span title={`${layers.filter((l) => l.defaultHidden).map((l) => l.title).join(', ')} not counted, as in the rest of the figures.`} className="text-muted"><Info size={15} aria-hidden /></span>
            ) : undefined}>
            {subSlices.length ? (
              <>
                <EChart option={subOpt} height={Math.max(200, subSlices.length * 24 + 40)} label={`${label} sites mapped by sub-category, ${scopeLabel}`} onClick={pickSlice} />
                <ul className="sr-only">{subSlices.map((d) => <li key={d.name}>{d.name}: {fmt(d.value)}</li>)}</ul>
              </>
            ) : <p className="py-6 text-center text-sm text-muted">Nothing mapped for {label} in {shortLabel}.</p>}
          </ChartCard>
        )}
          <ChartCard title={`${siteNoun} per district`}
            subtitle={`${provinceName ? `Districts in ${provinceName}` : 'All 30 districts'} · most sites first · click to pick`}
            loading={loading}>
            {anything ? (
              <EChart option={sitesOpt} height={Math.max(200, rows.length * 22 + 16)} label={`${siteNoun} per district`} onClick={pickByName} />
            ) : (
              <p className="py-8 text-center text-sm text-muted">Nothing mapped for {label} in {provinceName ?? 'Rwanda'} yet.</p>
            )}
          </ChartCard>

        {seekerKey && (
          <ChartCard title={`Youth job seekers in ${SEEKER_LABELS[seekerKey]} vs ${label} sites, per district`}
            subtitle={seekersHere
              ? `Job seekers from MIFOTRA · ${fmt(seekersHere.youth)} youth · ${pct(seekersHere.youth, seekersHere.youthSeekers)} of youth job seekers · ${fmt(seekersHere.all)} of all ages · ${seekersWholeDistrict ? `${pickedDistrict?.name ?? ''} (whole district)` : scopeLabel} · click to pick`
              : seekersFailed ? 'The MIFOTRA job seekers register could not be loaded' : 'Loading'}
            loading={!seekers && !seekersFailed}
            action={<span title={SEEKERS_NOTE} className="text-muted"><Info size={15} aria-hidden /></span>}>
            {seekerRows.length ? (
              <EChart option={seekerOpt} height={Math.max(220, seekerRows.length * 22 + 56)} label={`Youth job seekers in ${SEEKER_LABELS[seekerKey]} vs ${label} sites, per district`} onClick={pickByName} />
            ) : seekersFailed ? (
              <p className="py-6 text-center text-sm text-muted">Check that your portal account can open the job seekers layer, then reload the page.</p>
            ) : <span />}
          </ChartCard>
        )}

        {stacked && anything && (
          <ChartCard title={`${label} sites per district, by type`}
            subtitle={`${counted.map((l) => l.title).join(', ')} · ${provinceName ? `districts in ${provinceName}` : 'all 30 districts'}, most first · click to pick`}
            loading={loading}>
            <EChart option={stackOpt} height={Math.max(220, scopeDistricts.length * 22 + 44)} label={`${label} sites per district, stacked by type`} onClick={pickByName} />
          </ChartCard>
        )}

        {cat === 'industry' && fdaDef && (
          <ChartCard title="Food & beverage industries per district"
            subtitle={`${provinceName ? `Districts in ${provinceName}` : 'All 30 districts'}, most first · click to pick`} loading={loading}>
            <EChart option={fdaOpt} height={Math.max(180, scopeDistricts.length * 22 + 16)} label="Food and beverage industries per district" onClick={pickByName} />
          </ChartCard>
        )}
        {cat === 'industry' && (
          <ChartCard title="Industrial park area per district"
            subtitle={`Hectares of industrial parks and special economic zones · ${parkDistricts ? `the ${parkDistricts === 1 ? 'district' : `${parkDistricts} districts`} with one` : shortLabel} · click to pick`}
            loading={parks === null}>
            {parkDistricts ? (
              <EChart option={parkHaOpt} height={Math.max(120, parkDistricts * 26 + 16)} label="Industrial park area per district, hectares" onClick={pickByName} />
            ) : <p className="py-6 text-center text-sm text-muted">No industrial park mapped in {shortLabel}.</p>}
          </ChartCard>
        )}


        {/* A breakdown already shown whole in the pie at the top is not repeated. */}
        {detail.groups.filter((g) => !(g === subGroup && g.rows.length <= 7)).map((g) => (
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


        {cat === 'industry' && (
          <ChartCard title="Food & beverage industries" subtitle={`By FDA category · ${scopeLabel}`} loading={industries === null}>
            {industries && industries.length === 0
              ? <p className="py-6 text-center text-sm text-muted">No FDA-registered industries mapped in {shortLabel}.</p>
              : <EChart option={industryOption(industries ?? [], mode)} height={230} label={`Food and beverage industries by category, ${scopeLabel}`} />}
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
        {cat === 'agriculture' && basketDef && (
          <ChartCard title="Food basket sites per district"
            subtitle={`${provinceName ? `Districts in ${provinceName}` : 'All 30 districts'}, most first · click to pick`} loading={loading}>
            <EChart option={basketCountOpt} height={Math.max(180, scopeDistricts.length * 22 + 16)} label="Food basket sites per district" onClick={pickByName} />
          </ChartCard>
        )}
        {cat === 'agriculture' && foodBasket && (
          <ChartCard title="Food basket area per district"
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
          <ChartCard title={trees?.level === 'sector' ? `Coffee trees per sector · ${trees.place ?? ''}` : 'Coffee trees per district'}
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
          <ChartCard title="Agriculture cooperatives"
            subtitle={`${fmt(coopSum.count)} cooperatives · ${fmt(coopSum.members)} members · ${scopeLabel}`}
            action={<span title="From the agriculture cooperatives register (almost all livestock). Members are as recorded; in some rows men and women do not add up to the total, so the split uses men + women." className="text-muted"><Info size={15} aria-hidden /></span>}>
            {coopSum.count ? (
              <div className="grid grid-cols-1 gap-5">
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
        {cat === 'projects' && (
          <ChartCard title="Government projects" loading={govProjects === null}
            subtitle={`${fmt(projectsHere.length)} projects · ${scopeLabel} · click one to show it alone on the map`}>
            <input type="search" value={projectQuery} onChange={(e) => setProjectQuery(e.target.value)} placeholder="Search a project, ministry or agency"
              aria-label="Search government projects"
              className="mb-2 w-full rounded-md border border-line bg-card px-2.5 py-1.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none" />
            <ul className="max-h-[440px] divide-y divide-line/70 overflow-y-auto">
              {projectsHere.filter((p) => !projectQuery.trim() || `${p.name} ${p.ministry} ${p.agency}`.toLowerCase().includes(projectQuery.trim().toLowerCase())).map((p) => {
                const on = projectPick?.kind === 'project' && projectPick.value === p.name;
                const mapped = p.districts.length > 0;
                return (
                  <li key={p.name}>
                    <button type="button" disabled={!mapped} onClick={() => pickProject('project', p.name)} aria-pressed={on}
                      className={`flex w-full items-baseline justify-between gap-3 px-1 py-2 text-left transition ${on ? 'bg-accent-soft' : mapped ? 'hover:bg-surface' : 'cursor-default'}`}>
                      <span className="min-w-0">
                        <span className={`block text-sm font-medium ${on ? 'text-accent-strong' : 'text-ink'}`}>{p.name}</span>
                        <span className="text-[11px] text-muted">{[p.ministry, p.agency && p.agency !== p.ministry ? p.agency : ''].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="tabular shrink-0 text-xs text-ink2">
                        {p.districts.length === 30 ? 'All districts' : mapped ? `${p.districts.length} district${p.districts.length === 1 ? '' : 's'}` : 'National, no district'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </ChartCard>
        )}
        {cat === 'projects' && flagships && (
          <ChartCard title="Youth agri flagship projects"
            subtitle={`${fmt(flagshipsHere.length + flagshipsUnlocated.length)} sites · ${scopeLabel} · each site shown as the sector or district it names`}>
            <FlagshipList sites={flagshipsHere} unlocated={flagshipsUnlocated} onPickDistrict={(id) => pickDistrict(id)} />
          </ChartCard>
        )}

        <ChartCard title="All districts compared" loading={loading}
          subtitle={`${provinceName ? `Districts in ${provinceName}` : 'All 30 districts'} · sites per 10,000 youth · click a column to sort, a row to pick`}>
          <DistrictTable rows={rows} selected={districtCode} onPick={pickDistrict} extra={tableExtra}
            csvName={fileName(`${label} by district ${provinceName ?? 'Rwanda'}`).replace(/\.png$/, '')} />
        </ChartCard>
        </div>
      </div>

      <p className="flex items-start gap-2 text-xs text-muted"><Info size={13} className="mt-px shrink-0" aria-hidden />{DATA_NOTE}</p>
    </div>
  );
}

/** Headline figures as tiles; a tile with `onClick` is a button (pressed while `active`). */
function StatTiles({ items }: { items: { label: string; value: string; sub?: string; color?: string; active?: boolean; onClick?: () => void }[] }) {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {items.map((it) => {
        const body = (
          <>
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
              {it.color && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.color }} />}
              {it.label}
            </span>
            <span className="tabular mt-1 block text-2xl font-semibold tracking-tight text-ink">{it.value}</span>
            {it.sub && <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">{it.sub}</span>}
          </>
        );
        const base = 'block w-full rounded-lg border px-3 py-2.5 text-left';
        return it.onClick ? (
          <button key={it.label} type="button" onClick={it.onClick} aria-pressed={!!it.active}
            className={`${base} transition ${it.active ? 'border-accent bg-accent-soft' : 'border-line bg-surface/60 hover:border-accent/60'}`}>{body}</button>
        ) : <div key={it.label} className={`${base} border-line bg-surface/60`}>{body}</div>;
      })}
    </div>
  );
}