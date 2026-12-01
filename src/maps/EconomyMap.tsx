import { useEffect, useMemo, useRef, useState } from 'react';
import '../lib/arcgis';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import SimpleRenderer from '@arcgis/core/renderers/SimpleRenderer';
import ClassBreaksRenderer from '@arcgis/core/renderers/ClassBreaksRenderer';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import PopupTemplate from '@arcgis/core/PopupTemplate';
import Extent from '@arcgis/core/geometry/Extent';
import type FeatureLayerView from '@arcgis/core/views/layers/FeatureLayerView';
import { LAYERS, districtWhere, layerWhere, popupSpec, type LayerDef, type SectorId, type WhereContext } from '../config/sectors';
import { toMapGeoJson } from '../data/foodBasket';
import { SERVICES, layerUrl, type FoodBasket } from '../lib/api';
import { classBreaks } from '../data/youth';
import { compact } from '../lib/format';
import { COLORS, SECTOR_COLORS, type Mode } from '../theme';
import { RWANDA_EXTENT, isDarkBasemap, loadBasemapChoice, makeBasemap } from './basemap';
import { addMapControls } from './controls';

export type EconomyView = 'points' | 'density';

interface Props {
  active: Set<SectorId>;
  hiddenLayers: Set<string>;
  selected: string | null;
  onSelect: (id: string | null) => void;
  mode: Mode;
  view: EconomyView;
  foodBasket: FoodBasket | null;
  /** Opportunities per district for the active layers (density view). */
  densityCounts: Map<string, number>;
  /** What each layer needs to filter to one district (names, located object ids). */
  whereCtx: WhereContext;
}

function popupFor(def: LayerDef): PopupTemplate {
  const spec = popupSpec(def);
  return new PopupTemplate({
    title: spec.title,
    content: [{ type: 'fields', fieldInfos: spec.fieldInfos }],
    expressionInfos: spec.expressionInfos,
    outFields: spec.outFields,
  });
}

function pointRenderer(sector: SectorId, mode: Mode) {
  return new SimpleRenderer({
    symbol: new SimpleMarkerSymbol({
      color: SECTOR_COLORS[sector][mode],
      size: 7,
      outline: { color: mode === 'dark' ? [11, 17, 32, 0.9] : [255, 255, 255, 0.95], width: 1 },
    }),
  });
}

function clusters(sector: SectorId, mode: Mode) {
  const color = SECTOR_COLORS[sector][mode];
  return {
    type: 'cluster' as const,
    clusterRadius: '60px',
    clusterMinSize: '20px',
    clusterMaxSize: '46px',
    symbol: new SimpleMarkerSymbol({ color, outline: { color: [255, 255, 255, 0.9], width: 1.5 } }),
    labelingInfo: [{
      deconflictionStrategy: 'none' as const,
      labelExpressionInfo: { expression: "Text($feature.cluster_count, '#,###')" },
      symbol: { type: 'text' as const, color: '#ffffff', font: { weight: 'bold' as const, family: 'Noto Sans', size: '10px' } },
      labelPlacement: 'center-center' as const,
    }],
    popupEnabled: false,
  };
}


export default function EconomyMap({ active, hiddenLayers, selected, onSelect, mode, view, foodBasket, densityCounts, whereCtx }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MapView | null>(null);
  const pointLayers = useRef(new Map<string, FeatureLayer | GeoJSONLayer>());
  const districtsRef = useRef<FeatureLayer | null>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [failedLayers, setFailedLayers] = useState<string[]>([]);
  const [basemapId, setBasemapId] = useState<string>(loadBasemapChoice);

  // View, district outlines and the GeoHub point layers: created once.
  useEffect(() => {
    if (!host.current) return;
    const districts = new FeatureLayer({
      url: layerUrl(SERVICES.youth),
      outFields: ['district_id', 'district'],
      popupEnabled: false,
      title: 'Districts',
    });
    districtsRef.current = districts;
    // Loads of a view torn down by unmount (or React StrictMode's dev double mount) reject; that is not a failure.
    let live = true;

    const points = LAYERS.filter((l) => l.source.kind === 'service').map((def) => {
      const id = def.source.kind === 'service' ? def.source.id : 0;
      const layer = new FeatureLayer({
        url: layerUrl(`${SERVICES.opportunities}/${id}`),
        title: def.title,
        outFields: popupFor(def).outFields,
        popupTemplate: popupFor(def),
        renderer: pointRenderer(def.sector, mode),
        featureReduction: clusters(def.sector, mode),
      });
      layer.load().catch(() => live && setFailedLayers((f) => (f.includes(def.key) ? f : [...f, def.key])));
      pointLayers.current.set(def.key, layer);
      return layer;
    });

    const map = new ArcGISMap({ basemap: makeBasemap(loadBasemapChoice()), layers: [districts, ...points] });
    const mv = new MapView({
      container: host.current,
      map,
      extent: new Extent(RWANDA_EXTENT),
      constraints: { minZoom: 7, snapToZoom: false },
      ui: { components: ['zoom'] },
      highlightOptions: { color: [37, 99, 235, 1], haloOpacity: 1, fillOpacity: 0.08 },
      popup: { dockEnabled: false, dockOptions: { buttonEnabled: false }, visibleElements: { collapseButton: false } },
    });
    viewRef.current = mv;
    const stopControls = addMapControls(mv, setBasemapId);

    // A click on a point opens its popup; a click on empty district area selects the district.
    const click = mv.on('click', async (e) => {
      const hit = await mv.hitTest(e);
      const graphics = hit.results.filter((r) => r.type === 'graphic');
      const onPoint = graphics.some((r) => 'graphic' in r && r.graphic.layer !== districts);
      if (onPoint) return;
      e.stopPropagation();
      const d = graphics.find((r) => 'graphic' in r && r.graphic.layer === districts);
      const id = d && 'graphic' in d ? String(d.graphic.attributes?.district_id ?? '') : null;
      selectRef.current(id && id !== selectedRef.current ? id : null);
    });

    return () => {
      live = false;
      stopControls();
      click.remove();
      mv.destroy();
      viewRef.current = null;
      pointLayers.current.clear();
      districtsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The food basket snapshot arrives separately; add it once.
  useEffect(() => {
    const mv = viewRef.current;
    if (!mv || !foodBasket || pointLayers.current.has('food-basket')) return;
    const def = LAYERS.find((l) => l.source.kind === 'foodBasket')!;
    const url = URL.createObjectURL(new Blob([toMapGeoJson(foodBasket)], { type: 'application/geo+json' }));
    const layer = new GeoJSONLayer({
      url,
      title: def.title,
      outFields: ['*'],
      popupTemplate: popupFor(def),
      renderer: pointRenderer(def.sector, mode),
      featureReduction: clusters(def.sector, mode),
      definitionExpression: layerWhere(def, selectedRef.current, whereCtx),
      visible: active.has(def.sector) && !hiddenLayers.has(def.key),
    });
    pointLayers.current.set(def.key, layer);
    mv.map?.add(layer, 1);
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foodBasket]);

  // Visibility follows the sector chips, per-layer toggles and the view mode.
  useEffect(() => {
    for (const def of LAYERS) {
      const layer = pointLayers.current.get(def.key);
      if (layer) layer.visible = view === 'points' && active.has(def.sector) && !hiddenLayers.has(def.key);
    }
  }, [active, hiddenLayers, view, foodBasket]);

  // District filter on every point layer.
  useEffect(() => {
    for (const def of LAYERS) {
      const layer = pointLayers.current.get(def.key);
      if (layer) layer.definitionExpression = layerWhere(def, selected, whereCtx);
    }
  }, [selected, foodBasket, whereCtx]);

  // Theme: symbol colours (the basemap is the user's own choice).
  useEffect(() => {
    for (const def of LAYERS) {
      const layer = pointLayers.current.get(def.key);
      if (!layer) continue;
      layer.renderer = pointRenderer(def.sector, mode);
      layer.featureReduction = clusters(def.sector, mode);
    }
  }, [mode]);

  // District layer: faint outlines in points view, choropleth of counts in density view.
  const density = useMemo(() => {
    const values = [...densityCounts.values()];
    return { breaks: classBreaks(values.length ? values : [0]), max: Math.max(0, ...values), dict: Object.fromEntries(densityCounts) };
  }, [densityCounts]);

  useEffect(() => {
    const d = districtsRef.current;
    if (!d) return;
    // Light outlines over imagery and the dark canvas, slate over the light basemaps.
    const outline = isDarkBasemap(basemapId) ? { color: [255, 255, 255, 0.75], width: 1 } : { color: [71, 85, 105, 0.6], width: 0.8 };
    if (view === 'points') {
      d.renderer = new SimpleRenderer({ symbol: new SimpleFillSymbol({ color: [0, 0, 0, 0], outline }) });
      return;
    }
    const ramp = COLORS[mode].accentScale;
    const edges = [0, ...density.breaks, density.max + 1];
    d.renderer = new ClassBreaksRenderer({
      valueExpression: `var d = Dictionary(${JSON.stringify(JSON.stringify(density.dict))}); var k = $feature.district_id; IIf(HasKey(d, k), d[k], 0)`,
      classBreakInfos: ramp.map((color, i) => ({
        minValue: edges[i],
        maxValue: i === ramp.length - 1 ? density.max + 1 : edges[i + 1],
        symbol: new SimpleFillSymbol({ color, outline: { color: mode === 'dark' ? [11, 17, 32, 0.9] : [255, 255, 255, 0.95], width: 0.8 } }),
      })),
    });
  }, [view, mode, density, basemapId]);

  // Highlight and frame the selected district.
  useEffect(() => {
    const mv = viewRef.current;
    const d = districtsRef.current;
    if (!mv || !d) return;
    let handle: { remove(): void } | null = null;
    let cancelled = false;
    (async () => {
      await mv.when();
      if (!selected) {
        mv.goTo(new Extent(RWANDA_EXTENT), { duration: 600 }).catch(() => undefined);
        return;
      }
      const q = d.createQuery();
      q.where = districtWhere(selected);
      q.returnGeometry = true;
      const res = await d.queryFeatures(q).catch(() => null);
      const f = res?.features[0];
      if (!f || cancelled) return;
      const lv = (await mv.whenLayerView(d)) as FeatureLayerView;
      handle = lv.highlight(f);
      mv.goTo({ target: f.geometry, padding: 30 }, { duration: 600 }).catch(() => undefined);
    })();
    return () => {
      cancelled = true;
      handle?.remove();
    };
  }, [selected]);

  return (
    <div className="relative h-full min-h-[460px] overflow-hidden rounded-xl border border-line bg-surface">
      <div ref={host} className="absolute inset-0" />
      {failedLayers.length > 0 && (
        <div className="absolute right-3 top-3 max-w-[260px] rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-card dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          {failedLayers.length === 1 ? 'One layer' : `${failedLayers.length} layers`} could not be drawn:{' '}
          {failedLayers.map((k) => LAYERS.find((l) => l.key === k)?.title).join(', ')}.
        </div>
      )}
      {view === 'density' && (
        <div className="absolute bottom-3 left-3 rounded-lg border border-line bg-card/95 px-3 py-2 text-[11px] text-ink2 shadow-card">
          <p className="mb-1.5 font-semibold text-ink">Mapped opportunities per district</p>
          <div className="flex">
            {COLORS[mode].accentScale.map((c) => <span key={c} className="h-2.5 w-9 first:rounded-l last:rounded-r" style={{ background: c }} />)}
          </div>
          <div className="tabular mt-1 flex justify-between text-muted"><span>0</span><span>{compact(density.max)}</span></div>
        </div>
      )}
    </div>
  );
}
