import { useEffect, useMemo, useRef, useState } from 'react';
import '../lib/arcgis';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import ClassBreaksRenderer from '@arcgis/core/renderers/ClassBreaksRenderer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils';
import Extent from '@arcgis/core/geometry/Extent';
import type FeatureLayerView from '@arcgis/core/views/layers/FeatureLayerView';
import { SERVICES, districtShapesOnce, layerUrl } from '../lib/api';
import type { DistrictShape } from '../lib/pointInPolygon';
import { labelMaxPx, labelMinPx } from './fitInDistrict';
import { districtLabelGraphics } from './labelGraphics';
import { districtWhere } from '../config/sectors';
import { equalIntervals, groupCount, groupLabel, spreadRamp, type AgeFilter, type District, type SexFilter } from '../data/youth';
import type { DistrictLabour } from '../data/labour';
import type { YouthIndicators } from '../data/nisr';
import { NEET_COLOR } from '../charts/youthCharts';
import { compact, fmt, pct } from '../lib/format';
import type { Mode } from '../theme';
import { DEFAULT_BASEMAP, MAX_ZOOM, PAN_LIMIT, RWANDA_EXTENT, VIEW_LODS, makeBasemap } from './basemap';
import { addMapControls } from './controls';
import { createAreaMask, createRwandaMask } from './rwandaMask';
import FilterBadge from './FilterBadge';
import MapLegend, { rampItems } from './MapLegend';
import { NEET_CLASSES, RATE_CLASSES, fixedClassItems, type RateClass } from './rateClasses';

export { RATE_CLASSES };
import MapExport from './MapExport';
import { labelValue } from '../lib/mapLabels';

interface Props {
  districts: District[];
  selected: string | null;
  /** Province shown on the map, or 'all'. */
  province: string;
  onSelect: (id: string | null) => void;
  mode: Mode;
  /** What the districts are shaded by. */
  metric?: YouthMetric;
  /** District labour indicators (NEET shading and the hover card). */
  labour?: Map<string, DistrictLabour>;
  /** Population shading for one age group and/or sex. */
  age?: AgeFilter;
  sex?: SexFilter;
  /** NISR youth rates, for the hover card's youth unemployment. */
  indicators?: Map<string, YouthIndicators>;
  /** Any other figure per district (a tab's indicator): shades the map in place of `metric`. */
  custom?: CustomMetric;
  /** Clears the province and district picked (the badge's clear button). */
  onClearArea?: () => void;
}

/** What the map shows: the picked district alone, else the province, else every district. */
export function shownWhere(selected: string | null, province: string, districts: District[]): string {
  return selected ? districtWhere(selected) : provinceWhere(province, districts);
}

export type YouthMetric = 'youth' | 'neet';

export type ValueKind = 'pct' | 'int' | 'dec1' | 'money';

export interface CustomMetric {
  /** District id -> value; districts without one show as "no data". */
  values: Map<string, number>;
  /** Legend title, e.g. "Youth unemployment rate per district". */
  title: string;
  /** Row name in the hover card, e.g. "Youth unemployment". */
  label: string;
  kind: ValueKind;
  ramp: { light: readonly string[]; dark: readonly string[] };
  /** A line under the legend (the source, or "province figure"). */
  note?: string;
  /** Fixed classes in place of equal steps (rates read against set thresholds). */
  classes?: readonly RateClass[];
}

/** Sequential ramps for the tab maps, light to dark (dark mode: dark to light). */
export const RAMPS = {
  amber: { light: ['#fde68a', '#fbbf24', '#f59e0b', '#d97706', '#92400e'], dark: ['#78350f', '#b45309', '#d97706', '#f59e0b', '#fcd34d'] },
  teal: { light: ['#99f6e4', '#2dd4bf', '#14b8a6', '#0f766e', '#134e4a'], dark: ['#134e4a', '#0f766e', '#14b8a6', '#2dd4bf', '#99f6e4'] },
  violet: { light: ['#ddd6fe', '#c4b5fd', '#a78bfa', '#7c3aed', '#4c1d95'], dark: ['#4c1d95', '#6d28d9', '#8b5cf6', '#a78bfa', '#ddd6fe'] },
  cyan: { light: ['#a5f3fc', '#67e8f9', '#22d3ee', '#0891b2', '#164e63'], dark: ['#164e63', '#0e7490', '#06b6d4', '#22d3ee', '#a5f3fc'] },
  green: { light: ['#bbf7d0', '#86efac', '#4ade80', '#16a34a', '#14532d'], dark: ['#14532d', '#15803d', '#22c55e', '#4ade80', '#bbf7d0'] },
  blue: { light: ['#bfdbfe', '#93c5fd', '#60a5fa', '#2563eb', '#1e3a8a'], dark: ['#1e3a8a', '#1d4ed8', '#3b82f6', '#60a5fa', '#bfdbfe'] },
} as const;

/** A value as the map shows it. */
export function formatValue(v: number, kind: ValueKind): string {
  if (kind === 'pct') return `${v.toFixed(1)}%`;
  if (kind === 'dec1') return v.toFixed(1);
  if (kind === 'money') return `${fmt(v)} RWF`;
  return fmt(v);
}

const NO_LABOUR = new Map<string, DistrictLabour>();

/**
 * Light to dark amber: NEET is a problem indicator, kept apart from the blue population scale. Even the
 * lightest class is clearly tinted: over imagery a near-white class reads as "no data".
 */
const NEET_RAMP = {
  light: ['#fde68a', '#fbbf24', '#f59e0b', '#d97706', '#92400e'],
  dark: ['#78350f', '#b45309', '#d97706', '#f59e0b', '#fcd34d'],
} as const;

/** Population classes, light to dark blue; the lightest is a real blue, not the grey of "no data". */
const YOUTH_RAMP = {
  light: ['#bfdbfe', '#93c5fd', '#60a5fa', '#2563eb', '#1e3a8a'],
  dark: ['#1e3a8a', '#1d4ed8', '#3b82f6', '#60a5fa', '#bfdbfe'],
} as const;

/** A district's label lines: its name, and the value it is shaded by. */
function labelLines(name: string | undefined, v: number | undefined, kind: ValueKind): string[] {
  return [String(name ?? '').toUpperCase(), ...(v === undefined ? [] : [labelValue(v, kind)])];
}

/**
 * District shading from a value per district id, in equal-interval classes (every colour covers the same
 * range). The values are joined to the district shapes in Arcade, since they are computed here
 * (an age group and sex, or the NEET table, which has no shapes).
 */
function classRenderer(values: Map<string, number>, ramp: readonly string[], mode: Mode, fixed?: readonly RateClass[]) {
  const edges = fixed ? [...fixed.map((c) => c.min), fixed[fixed.length - 1].max] : equalIntervals([...values.values()]);
  const colors = fixed ? fixed.map((c) => c.color) : spreadRamp(ramp, edges.length - 1);
  const dict = Object.fromEntries(values);
  const outline = { color: mode === 'dark' ? [11, 17, 32, 0.9] : [255, 255, 255, 0.95], width: 0.8 };
  const last = colors.length - 1;
  // Fixed classes include their lower bound only (10% is light yellow, not green); the end classes stay open.
  const breaks = fixed
    ? fixed.map((c, i) => ({ minValue: i === 0 ? 0 : c.min, maxValue: i === last ? 1e9 : c.max - 1e-9 }))
    : colors.map((_, i) => ({ minValue: edges[i], maxValue: edges[i + 1] }));
  return {
    renderer: new ClassBreaksRenderer({
      valueExpression: `var d = Dictionary(${JSON.stringify(JSON.stringify(dict))}); var k = $feature.district_id; IIf(HasKey(d, k), d[k], -1)`,
      defaultSymbol: new SimpleFillSymbol({ color: [203, 213, 225, 0.6], outline }),
      defaultLabel: 'No data',
      classBreakInfos: colors.map((color, i) => ({ ...breaks[i], symbol: new SimpleFillSymbol({ color, outline }) })),
    }),
    edges,
    colors,
  };
}

/** Map filter for one province, by district id (ids are two digits, so this is safe SQL). */
export function provinceWhere(province: string, districts: District[]): string {
  if (province === 'all') return '1=1';
  const ids = districts.filter((d) => d.province === province && /^\d{2}$/.test(d.id)).map((d) => `'${d.id}'`);
  return ids.length ? `district_id IN (${ids.join(',')})` : '1=1';
}

export default function YouthMap({
  districts, selected, province, onSelect, mode, metric = 'youth', labour = NO_LABOUR, age = 'all', sex = 'all', indicators, custom, onClearArea,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  /** The map's whole box: what the expand button shows full screen. */
  const boxRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MapView | null>(null);
  const layerRef = useRef<FeatureLayer | null>(null);
  const labelLayerRef = useRef<GraphicsLayer | null>(null);
  /** Metres per pixel once the map is still: the labels are fitted to the districts at this zoom. */
  const [resolution, setResolution] = useState(0);
  /** The map's width (labels grow with it), and whether a picture is being taken (labels larger still). */
  const [viewWidth, setViewWidth] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [shapes, setShapes] = useState<DistrictShape[] | null>(null);
  useEffect(() => {
    let live = true;
    districtShapesOnce().then((s) => live && setShapes(s)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const areaMaskRef = useRef<ReturnType<typeof createAreaMask> | null>(null);
  const lvRef = useRef<FeatureLayerView | null>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [hover, setHover] = useState<{ x: number; y: number; id: string } | null>(null);
  const [failed, setFailed] = useState(false);

  const byId = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);
  const showNeet = metric === 'neet' && [...labour.values()].some((l) => l.neet !== null);
  const neetCounts = showNeet && sex !== 'all';
  // Classes span the districts on show (the province picked), so its differences stay visible.
  const shown = useMemo(() => (province === 'all' ? districts : districts.filter((d) => d.province === province)), [districts, province]);
  const values = useMemo(() => {
    if (custom) {
      const ids = new Set(shown.map((d) => d.id));
      return new Map([...custom.values].filter(([id, v]) => ids.has(id) && Number.isFinite(v)));
    }
    if (showNeet) {
      return new Map(shown.flatMap((d) => {
        // With a sex picked: how many NEET young women (or men) live there; otherwise the NEET rate.
        const v = neetCounts ? d.neet?.[sex as 'female' | 'male'] : labour.get(d.id)?.neet;
        return v === null || v === undefined ? [] : [[d.id, v] as [string, number]];
      }));
    }
    return new Map(shown.map((d) => [d.id, groupCount(d, age, sex)]));
  }, [custom, showNeet, neetCounts, shown, labour, age, sex]);
  // The NEET rate (not the counts by sex) and any custom map that asks for them use the fixed rate classes.
  const fixed = custom ? custom.classes : showNeet && !neetCounts ? NEET_CLASSES : undefined;
  const { renderer, edges, colors } = useMemo(
    () => classRenderer(values, custom ? custom.ramp[mode] : showNeet ? NEET_RAMP[mode] : YOUTH_RAMP[mode], mode, fixed),
    [values, custom, showNeet, mode, fixed],
  );
  const group = groupLabel(age, sex);

  // Create the view once.
  useEffect(() => {
    if (!host.current) return;
    const layer = new FeatureLayer({
      url: layerUrl(SERVICES.youth),
      outFields: ['district_id', 'district', 'total_youth_number', 'youth_percentage'],
      popupEnabled: false,
      title: 'Youth population by district',
      // Lets the satellite imagery show through the district colours.
      opacity: 0.82,
      definitionExpression: shownWhere(selected, province, districts),
    });
    // District names and values, each sized to fit its district (see districtLabelGraphics).
    const labelLayer = new GraphicsLayer({ title: 'District labels', listMode: 'hide' });
    // Shading outside Rwanda, above the districts (their shapes reach into Lake Kivu); under it, the shading
    // outside the picked province or district.
    const mask = createRwandaMask(DEFAULT_BASEMAP);
    const areaMask = createAreaMask(DEFAULT_BASEMAP);
    areaMaskRef.current = areaMask;
    const map = new ArcGISMap({ basemap: makeBasemap(DEFAULT_BASEMAP), layers: [layer, labelLayer, areaMask.layer, mask.layer] });
    const view = new MapView({
      container: host.current,
      map,
      extent: new Extent(RWANDA_EXTENT),
      constraints: { lods: VIEW_LODS, minZoom: 7, maxZoom: MAX_ZOOM, snapToZoom: false, rotationEnabled: false, geometry: new Extent(PAN_LIMIT) },
      ui: { components: ['zoom'] },
      highlightOptions: { color: [37, 99, 235, 1], haloOpacity: 1, fillOpacity: 0.12 },
      popupEnabled: false,
    });
    viewRef.current = view;
    layerRef.current = layer;
    labelLayerRef.current = labelLayer;
    const stopControls = addMapControls(view, (id) => {
      mask.restyle(id);
      areaMask.restyle(id);
    }, boxRef.current);
    // A view torn down by unmount (or React StrictMode's dev double mount) rejects its loads; that is not a failure.
    let live = true;
    view.whenLayerView(layer).then((lv) => live && (lvRef.current = lv as FeatureLayerView)).catch(() => live && setFailed(true));
    layer.load().catch(() => live && setFailed(true));
    // Labels are refitted to the districts once the map stops moving.
    const zoomWatch = reactiveUtils.watch(
      () => (view.stationary ? `${view.resolution}|${view.width}` : ''),
      (k) => {
        if (!live || !k) return;
        const [r, w] = String(k).split('|').map(Number);
        if (r > 0) setResolution(r);
        if (w > 0) setViewWidth(w);
      },
      { initial: true },
    );

    const hitDistrict = async (e: { x: number; y: number }) => {
      const hit = await view.hitTest(e, { include: [layer] });
      const g = hit.results.find((r) => r.type === 'graphic');
      return g && 'graphic' in g ? String(g.graphic.attributes?.district_id ?? '') : null;
    };
    const move = view.on('pointer-move', async (e) => {
      const id = await hitDistrict(e);
      if (host.current) host.current.style.cursor = id ? 'pointer' : 'default';
      setHover(id ? { x: e.x, y: e.y, id } : null);
    });
    const leave = view.on('pointer-leave', () => setHover(null));
    const click = view.on('click', async (e) => {
      const id = await hitDistrict(e);
      selectRef.current(id && id !== selectedRef.current ? id : null);
    });

    return () => {
      live = false;
      zoomWatch.remove();
      stopControls();
      move.remove();
      leave.remove();
      click.remove();
      view.destroy();
      viewRef.current = null;
      layerRef.current = null;
      labelLayerRef.current = null;
      lvRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isRate = custom ? custom.kind === 'pct' : showNeet && !neetCounts;
  const kind: ValueKind = custom ? custom.kind : isRate ? 'pct' : 'int';
  // Shading follows the values; the labels are refitted whenever the values, the area or the zoom change.
  useEffect(() => {
    if (layerRef.current) layerRef.current.renderer = renderer;
  }, [renderer]);
  useEffect(() => {
    const labels = labelLayerRef.current;
    if (!labels) return;
    labels.removeAll();
    if (!shapes || resolution <= 0) return;
    const ids = new Set(selected ? [selected] : (province === 'all' ? districts : districts.filter((d) => d.province === province)).map((d) => d.id));
    const named = shapes.map((s) => ({ ...s, name: s.name || byId.get(s.id)?.name }));
    const items = named.filter((s) => ids.has(s.id)).map((s) => ({ id: s.id, rings: s.rings, lines: labelLines(s.name, values.get(s.id), kind) }));
    labels.addMany(districtLabelGraphics(items, resolution, { max: labelMaxPx(viewWidth, exporting), min: labelMinPx(exporting) }));
  }, [shapes, resolution, viewWidth, exporting, selected, province, districts, byId, values, kind]);

  // A picked district, or province, is all the map draws; everything around it is shaded.
  useEffect(() => {
    const where = shownWhere(selected, province, districts);
    const layer = layerRef.current;
    if (layer) layer.definitionExpression = where;
    const mask = areaMaskRef.current;
    if (!layer || !mask) return;
    if (where === '1=1') {
      mask.set(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const q = layer.createQuery();
        q.where = where;
        q.returnGeometry = true;
        q.outSpatialReference = { wkid: 4326 } as __esri.SpatialReference;
        const res = await layer.queryFeatures(q);
        if (!cancelled) mask.set(res.features.flatMap((f) => (f.geometry as __esri.Polygon | null)?.rings ?? []));
      } catch {
        if (!cancelled) mask.set(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected, province, districts]);

  // Highlight and zoom to the selection; zoom back out when it is cleared.
  useEffect(() => {
    const view = viewRef.current;
    const layer = layerRef.current;
    if (!view || !layer) return;
    let handle: { remove(): void } | null = null;
    let cancelled = false;
    (async () => {
      await view.when();
      if (!selected) {
        if (province === 'all') {
          view.goTo(new Extent(RWANDA_EXTENT), { duration: 600 }).catch(() => undefined);
          return;
        }
        const q = layer.createQuery();
        q.where = provinceWhere(province, districts);
        const res = await layer.queryExtent(q).catch(() => null);
        if (res?.extent && !cancelled) view.goTo(res.extent.expand(1.1), { duration: 600 }).catch(() => undefined);
        return;
      }
      const q = layer.createQuery();
      q.where = districtWhere(selected);
      q.returnGeometry = true;
      const res = await layer.queryFeatures(q).catch(() => null);
      const f = res?.features[0];
      if (!f || cancelled) return;
      const lv = lvRef.current ?? ((await view.whenLayerView(layer)) as FeatureLayerView);
      handle = lv.highlight(f);
      view.goTo({ target: f.geometry, padding: 40 }, { duration: 600 }).catch(() => undefined);
    })();
    return () => {
      cancelled = true;
      handle?.remove();
    };
  }, [selected, province]);

  const selectedDistrict = selected ? byId.get(selected) : undefined;
  const selectedRaw = selected ? values.get(selected) : undefined;
  const selectedValue = selectedRaw === undefined ? 'no data' : formatValue(selectedRaw, kind);
  const hoveredCustom = hover && custom ? values.get(hover.id) : undefined;
  const neetWho = sex === 'female' ? 'NEET young women' : 'NEET young men';
  const hovered = hover ? byId.get(hover.id) : undefined;
  const hoveredLabour = hover ? labour.get(hover.id) : undefined;
  const hoveredYouth = hover ? indicators?.get(hover.id) : undefined;

  const legendTitle = custom ? custom.title : neetCounts ? `${neetWho} per district` : showNeet ? 'Youth NEET rate per district' : `${group} per district`;
  const legendItems = fixed
    ? fixedClassItems(fixed, [...values.values()])
    : rampItems(colors, edges, isRate ? (v) => `${Number.isInteger(v) ? v : v.toFixed(1)}%` : kind === 'dec1' ? (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1)) : compact);
  const stepText = isRate ? `${Math.round((edges[1] - edges[0]) * 100) / 100} points` : kind === 'dec1' ? (edges[1] - edges[0]).toFixed(1) : compact(edges[1] - edges[0]);
  const scaleNote = fixed ? '' : `Equal steps of ${stepText}`;
  const legendNote = [
    selectedDistrict ? `${selectedDistrict.name}: ${selectedValue}` : '',
    scaleNote,
    province === 'all' ? '' : `${province} only`,
    custom?.note ?? '',
  ].filter(Boolean).join(' · ');
  return (
    <div ref={boxRef} className="relative h-full min-h-[340px] overflow-hidden sm:min-h-[420px] rounded-xl border border-line bg-surface">
      <div ref={host} className="absolute inset-0" />
      <FilterBadge label={selectedDistrict ? `${selectedDistrict.name} district` : province === 'all' ? null : province} onClear={onClearArea} />

      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-card/80 p-6 text-center text-sm text-ink2">
          The district map could not be loaded. The charts still use the latest data.
        </div>
      )}

      {hovered && hover && (
        <div className="pointer-events-none absolute z-10 min-w-[220px] rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-card"
          style={{ left: Math.min(hover.x + 14, (host.current?.clientWidth ?? 400) - 240), top: hover.y + 14 }}>
          <p className="text-sm font-semibold text-ink">{hovered.name}</p>
          <p className="text-muted">{hovered.province}</p>
          <div className="tabular mt-1.5 space-y-0.5 text-ink2">
            {custom && (
              <p className="flex justify-between gap-4 text-accent-strong">
                <span>{custom.label}</span>
                <b>{hoveredCustom === undefined ? 'no data' : formatValue(hoveredCustom, custom.kind)}</b>
              </p>
            )}
            {!custom && !showNeet && (age !== 'all' || sex !== 'all') && (
              <p className="flex justify-between gap-4 text-accent-strong">
                <span>{group}</span>
                <b>{fmt(groupCount(hovered, age, sex))} · {pct(groupCount(hovered, age, sex), hovered.total)}</b>
              </p>
            )}
            <p className="flex justify-between gap-4"><span>Youth (16–30)</span><b className="text-ink">{fmt(hovered.total)}</b></p>
            <p className="flex justify-between gap-4"><span>Male</span><b className="text-ink">{fmt(hovered.male)} · {pct(hovered.male, hovered.total)}</b></p>
            <p className="flex justify-between gap-4"><span>Female</span><b className="text-ink">{fmt(hovered.female)} · {pct(hovered.female, hovered.total)}</b></p>
          </div>
          {hoveredLabour && (
            <div className="tabular mt-1.5 space-y-0.5 border-t border-line pt-1.5 text-ink2">
              {hoveredLabour.neet !== null && (
                <p className="flex justify-between gap-4"><span>Youth NEET</span><b style={{ color: NEET_COLOR[mode] }}>{hoveredLabour.neet.toFixed(1)}%</b></p>
              )}
              {hovered.neet && (
                <>
                  <p className="flex justify-between gap-4"><span>NEET young women</span><b className="text-ink">{fmt(hovered.neet.female)}</b></p>
                  <p className="flex justify-between gap-4"><span>NEET young men</span><b className="text-ink">{fmt(hovered.neet.male)}</b></p>
                </>
              )}
              {hoveredYouth?.unemployment != null ? (
                <p className="flex justify-between gap-4"><span>Youth unemployment</span><b className="text-ink">{hoveredYouth.unemployment.toFixed(1)}%</b></p>
              ) : hoveredLabour.unemployment !== null && (
                <p className="flex justify-between gap-4"><span>Unemployment (16+)</span><b className="text-ink">{hoveredLabour.unemployment.toFixed(1)}%</b></p>
              )}
              {hoveredLabour.earnings !== null && (
                <p className="flex justify-between gap-4"><span>Median monthly pay</span><b className="text-ink">{fmt(hoveredLabour.earnings)} RWF</b></p>
              )}
              <p className="text-[10.5px] text-muted">Labour Force Survey {hoveredLabour.year ?? ''}</p>
            </div>
          )}
        </div>
      )}

      <MapLegend title={legendTitle} items={legendItems} note={legendNote} />
      <MapExport view={() => viewRef.current} prepare={() => { setExporting(true); return () => setExporting(false); }} title={`${legendTitle}${province === 'all' ? ' · Rwanda' : ` · ${province}`}`}
        subtitle={selectedDistrict ? `${selectedDistrict.name} highlighted: ${selectedValue}` : undefined}
        legend={{ items: legendItems, note: [scaleNote, custom?.note ?? ''].filter(Boolean).join(' · ') }}
        />
    </div>
  );
}
