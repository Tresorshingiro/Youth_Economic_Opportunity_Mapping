import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../lib/arcgis';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import SimpleRenderer from '@arcgis/core/renderers/SimpleRenderer';
import ClassBreaksRenderer from '@arcgis/core/renderers/ClassBreaksRenderer';
import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import CIMSymbol from '@arcgis/core/symbols/CIMSymbol';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import PopupTemplate from '@arcgis/core/PopupTemplate';
import Extent from '@arcgis/core/geometry/Extent';
import type FeatureLayerView from '@arcgis/core/views/layers/FeatureLayerView';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Graphic from '@arcgis/core/Graphic';
import Polygon from '@arcgis/core/geometry/Polygon';
import Polyline from '@arcgis/core/geometry/Polyline';
import Point from '@arcgis/core/geometry/Point';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import TextSymbol from '@arcgis/core/symbols/TextSymbol';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils';
import { EXTRA_SERVICES, LAYERS, SECTORS, districtWhere, layerPath, layerWhere, popupSpec, valuesWhere, sectorLabel, type LayerDef, type SectorId, type WhereContext } from '../config/sectors';
import { toMapGeoJson } from '../data/foodBasket';
import type { FlagshipSet } from '../data/flagships';
import type { CoopSet } from '../data/cooperatives';
import type { Area } from '../data/area';
import { basketOutlineWhere, basketPointWhere, outerEdges } from './areaFocus';
import { layerShown, type SectorFilter } from '../data/sectorFilter';
import { SERVICES, districtShapesOnce, layerUrl, type FoodBasket } from '../lib/api';
import type { DistrictShape } from '../lib/pointInPolygon';
import { compact, fmt } from '../lib/format';
import { districtRoom, fitGroup, labelMaxPx, labelMinPx } from './fitInDistrict';
import { districtLabelGraphics } from './labelGraphics';
import { bubbleLayout, bubbleSize, bubbleSvg, districtGroups, groupSlices, groupsOn, svgDataUrl, type DistrictGroup } from '../data/districtGroups';
import PictureMarkerSymbol from '@arcgis/core/symbols/PictureMarkerSymbol';
import type { LayerStats } from '../data/economy';
import FilterBadge from './FilterBadge';
import { PER_YOUTH, densityBreaks, densityClasses, fmtDensity, type DensityDistrict, type DensityMeasure } from '../data/density';
import { SECTOR_COLORS, type Mode } from '../theme';
import { DEFAULT_BASEMAP, MAX_ZOOM, PAN_LIMIT, RWANDA_EXTENT, VIEW_LODS, isDarkBasemap, makeBasemap } from './basemap';
import { addMapControls } from './controls';
import { createAreaMask, createRwandaMask } from './rwandaMask';
import EconomyFilterPanel from './EconomyFilterPanel';
import MapExport from './MapExport';
import type { LegendRow } from '../lib/exportImage';
import { layerStyle, type LayerStyle, type MarkerShape } from './layerStyle';

interface Props {
  filter: SectorFilter;
  onFilter: (f: SectorFilter) => void;
  /** The picked area (province down to village), or null for all of Rwanda. */
  area: Area | null;
  /** Village outlines of a picked sector, cell or village (null for provinces and districts, or while loading). */
  areaRings?: number[][][] | null;
  /** A district clicked on the map (its code), or null to clear. */
  onSelect: (code: string | null) => void;
  mode: Mode;
  foodBasket: FoodBasket | null;
  /** Youth agriculture flagship sites, shown as the sector or district each names. */
  flagships?: FlagshipSet | null;
  /** Agriculture cooperatives, placed by their x/y fields. */
  cooperatives?: CoopSet | null;
  /** What each layer needs to filter to one district (names, located object ids). */
  whereCtx: WhereContext;
  /** One layer's records narrowed to some values of a field (a mineral picked on the Mining tab). */
  fieldFilter?: { layer: string; field: string; values: string[] } | null;
  /** Records per sector and per layer in the current scope, for the filter panel. */
  sectorCounts?: Partial<Record<SectorId, number>>;
  layerCounts?: Map<string, number>;
  shownTotal?: number;
  scopeTotal?: number;
  scopeLabel?: string;
  /**
   * District shading (the default view, with every category on): opportunities per district, by count or per
   * 10,000 youth. Null shows the sites themselves, clustered.
   */
  density?: { data: Map<string, DensityDistrict>; measure: DensityMeasure; onMeasure: (m: DensityMeasure) => void } | null;
  /**
   * How sites are coloured: by category (the overview, every category at once) or by layer (a category's own tab:
   * each layer its own colour and marker shape). Fixed for the map's life.
   */
  colorBy?: 'category' | 'layer';
  /**
   * Sites per district and layer. Across Rwanda or a province the sites are grouped per district from these
   * (one circle per district); picking a district shows its sites.
   */
  stats?: LayerStats[];
}

/**
 * Zoomed in closer than this (about a district filling the map), the district circles give way to the sites
 * themselves, so zooming in shows where the opportunities are.
 */
export const GROUP_MIN_SCALE = 400_000;


/** Where the map is filtered to: the districts layer shows only these. */
export function districtsShownWhere(area: Area | null): string {
  if (!area) return '1=1';
  return area.level === 'province' ? `district_id LIKE '${area.code}%'` : districtWhere(area.code.slice(0, 2));
}

/** Density classes, light to dark; districts with nothing mapped get the grey of their own class. */
const DENSITY_RAMP = {
  light: ['#c7d2fe', '#a5b4fc', '#818cf8', '#6366f1', '#4338ca', '#312e81'],
  dark: ['#312e81', '#4338ca', '#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe'],
} as const;
const NONE_FILL = [148, 163, 184, 0.35];

/** Classes, colours and renderer for the density view. */
function densityStyle(data: Map<string, DensityDistrict>, measure: DensityMeasure, mode: Mode, outline: { color: number[]; width: number }) {
  const values = [...data.values()].map((d) => d.value);
  const max = Math.max(0, ...values);
  const show = measure === 'total' ? (v: number) => fmt(Math.round(v)) : fmtDensity;
  const classes = densityClasses(densityBreaks(values), max, show);
  const ramp = DENSITY_RAMP[mode];
  const colors = classes.map((_, i) => ramp[Math.round((i * (ramp.length - 1)) / Math.max(1, classes.length - 1))]);
  const dict = JSON.stringify(JSON.stringify(Object.fromEntries([...data].map(([id, d]) => [id, d.value]))));
  const renderer = new ClassBreaksRenderer({
    valueExpression: `var d = Dictionary(${dict}); var k = $feature.district_id; IIf(HasKey(d, k), d[k], -1)`,
    defaultSymbol: new SimpleFillSymbol({ color: [0, 0, 0, 0], outline }),
    classBreakInfos: [
      { minValue: -0.5, maxValue: 0, symbol: new SimpleFillSymbol({ color: NONE_FILL, outline }), label: 'None mapped' },
      ...classes.map((c, i) => ({ minValue: c.min, maxValue: c.max, label: c.label, symbol: new SimpleFillSymbol({ color: [...hexRgb(colors[i]), 0.78], outline }) })),
    ],
  });
  return { renderer, classes, colors };
}

/** Closer than this every site is drawn on its own, so its name can show. */
const CLUSTER_MAX_SCALE = 40_000;
/** Site names from about zoom 15. */
const NAME_SCALE = 20_000;

/** Food basket site outlines from about zoom 13, where a site is big enough to see. */
const OUTLINE_MIN_SCALE = 60_000;

const FOCUS =[250, 178, 25] as const; // the picked area, amber as in School_report

const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const LABEL_TEXT ={ type: 'text' as const, color: '#ffffff', haloColor: [0, 0, 0, 0.7], haloSize: 1.25 };

function popupFor(def: LayerDef): PopupTemplate {
  const spec = popupSpec(def);
  return new PopupTemplate({
    title: spec.title,
    content: [{ type: 'fields', fieldInfos: spec.fieldInfos }],
    expressionInfos: spec.expressionInfos,
    outFields: spec.outFields,
  });
}

/** A five-pointed star (SVG path in a 100 x 100 box): flagship sites stand out from the round sites around them. */
const STAR = 'M50 2 L61.8 36.2 L98 36.6 L69 58.3 L79.4 93 L50 72.4 L20.6 93 L31 58.3 L2 36.6 L38.2 36.2 Z';

/** Marker sizes per shape, so a square, diamond or triangle looks as heavy as a 9 px circle. */
const SHAPE_SIZE: Record<Exclude<MarkerShape, 'star'>, number> = { circle: 9, square: 8, diamond: 10, triangle: 11 };

function pointRenderer({ color, shape }: LayerStyle) {
  if (shape === 'star') {
    return new SimpleRenderer({
      symbol: new SimpleMarkerSymbol({ style: 'path', path: STAR, color, size: 20, outline: { color: [255, 255, 255, 1], width: 1.5 } }),
    });
  }
  return new SimpleRenderer({
    symbol: new SimpleMarkerSymbol({
      style: shape,
      color,
      size: SHAPE_SIZE[shape],
      // A white ring keeps every colour readable over fields, forest and roofs.
      outline: { color: [255, 255, 255, 0.95], width: 1.25 },
    }),
  });
}

/**
 * Areas (industrial parks): a tinted outline, plus a square marker at the centre that keeps a park visible
 * at national scale, where its outline is a few pixels wide.
 */
function areaRenderer(color: string) {
  const [r, g, b] = hexRgb(color);
  const solid = [r, g, b, 255];
  const square = { rings: [[[0, 0], [16, 0], [16, 16], [0, 16], [0, 0]]] };
  return new SimpleRenderer({
    symbol: new CIMSymbol({
      data: {
        type: 'CIMSymbolReference',
        symbol: {
          type: 'CIMPolygonSymbol',
          symbolLayers: [
            {
              type: 'CIMVectorMarker',
              enable: true,
              size: 13,
              anchorPointUnits: 'Relative',
              frame: { xmin: 0, ymin: 0, xmax: 16, ymax: 16 },
              markerPlacement: { type: 'CIMMarkerPlacementPolygonCenter', method: 'OnPolygon', offsetX: 0, offsetY: 0, clipAtBoundary: false },
              markerGraphics: [{
                type: 'CIMMarkerGraphic',
                geometry: square,
                symbol: {
                  type: 'CIMPolygonSymbol',
                  symbolLayers: [
                    { type: 'CIMSolidStroke', enable: true, width: 1.5, color: [255, 255, 255, 255] },
                    { type: 'CIMSolidFill', enable: true, color: solid },
                  ],
                },
              }],
              scaleSymbolsProportionally: true,
              respectFrame: true,
            },
            { type: 'CIMSolidStroke', enable: true, width: 1.5, color: solid },
            { type: 'CIMSolidFill', enable: true, color: [r, g, b, 70] },
          ],
        },
      } as unknown as __esri.CIMSymbolProperties['data'],
    }),
  });
}

/** The symbols for a layer: an area, a flagship star or a point of the layer's shape. */
function layerRenderer(def: LayerDef, mode: Mode, byLayer: boolean) {
  const style = layerStyle(def, mode, byLayer);
  return def.shape === 'polygon' ? areaRenderer(style.color) : pointRenderer(style);
}

const FLAGSHIP_DEF = LAYERS.find((l) => l.source.kind === 'flagship')!;
const COOP_DEF = LAYERS.find((l) => l.source.kind === 'cooperative')!;

/**
 * A flagship place's area: not shaded (the shading hid the other agriculture sites under it), but still there,
 * near-invisible, so hovering or clicking anywhere in the place names it and opens its popup. The place reads
 * from its outline (separate edge layer, without a sector's inner village borders) and its star.
 */
function flagshipFillRenderer(color: string) {
  const [r, g, b] = hexRgb(color);
  return new SimpleRenderer({ symbol: new SimpleFillSymbol({ color: [r, g, b, 0.01], outline: { color: [0, 0, 0, 0], width: 0 } }) });
}

/** A sector's edge solid, a district's dashed (the site is somewhere inside, not along it). */
function flagshipEdgeRenderer(hex: string) {
  const color = [...hexRgb(hex), 1];
  return new UniqueValueRenderer({
    field: 'level',
    defaultSymbol: new SimpleLineSymbol({ color, width: 2 }),
    uniqueValueInfos: [
      { value: 'sector', label: 'Sector named', symbol: new SimpleLineSymbol({ color, width: 2.25 }) },
      { value: 'district', label: 'District only', symbol: new SimpleLineSymbol({ color, width: 1.75, style: 'dash' }) },
    ],
  });
}

/** The place, how exact it is, and every flagship site in it. */
function flagshipPopup(): PopupTemplate {
  const spec = popupSpec(FLAGSHIP_DEF);
  return new PopupTemplate({
    title: spec.title,
    outFields: ['*'],
    content: [
      { type: 'fields', fieldInfos: spec.fieldInfos },
      { type: 'text', text: '{sites_html}' },
    ],
  });
}

/** The number of sites on the star itself, when a place holds more than one. */
const flagshipCountLabel = [{
  labelExpressionInfo: { expression: 'IIf($feature.count > 1, Text($feature.count), "")' },
  labelPlacement: 'center-center' as const,
  deconflictionStrategy: 'none' as const,
  symbol: { type: 'text' as const, color: '#ffffff', haloColor: [0, 0, 0, 0.35], haloSize: 0.75, font: { family: 'Noto Sans', size: 8.5, weight: 'bold' as const } },
}];

/** Areas and flagship stars are never grouped. */
const clusterable = (def: LayerDef) => def.shape !== 'polygon' && def.source.kind !== 'flagship';

/** Clusters in the layer's colour (always round: a cluster groups sites, whatever their shape). */
function clusters(color: string, on: boolean) {
  if (!on) return null;
  return {
    type: 'cluster' as const,
    clusterRadius: '60px',
    clusterMinSize: '18px',
    clusterMaxSize: '46px',
    maxScale: CLUSTER_MAX_SCALE,
    symbol: new SimpleMarkerSymbol({ color, outline: { color: [255, 255, 255, 0.95], width: 1.5 } }),
    labelingInfo: [{
      deconflictionStrategy: 'none' as const,
      labelExpressionInfo: { expression: "Text($feature.cluster_count, '#,###')" },
      symbol: { type: 'text' as const, color: '#ffffff', haloColor: [0, 0, 0, 0.45], haloSize: 1, font: { weight: 'bold' as const, family: 'Noto Sans', size: '10px' } },
      labelPlacement: 'center-center' as const,
    }],
    popupEnabled: false,
  };
}

function nameLabels(def: LayerDef) {
  if (!def.nameField) return [];
  return [{
    labelExpressionInfo: { expression: `$feature.${def.nameField}` },
    labelPlacement: def.shape === 'polygon' ? ('always-horizontal' as const) : ('above-center' as const),
    minScale: NAME_SCALE,
    symbol: { ...LABEL_TEXT, font: { family: 'Noto Sans', size: 9.5, weight: 'bold' as const } },
  }];
}

interface Hover {
  x: number;
  y: number;
  title: string;
  sector: SectorId;
  /** The layer's colour (and, outside a cluster, its name under the title). */
  color: string;
  layer: string;
  count: number | null; // cluster: sites in it
  /** In the density view: the district under the pointer. */
  district?: DensityDistrict;
  /** A district's circle of grouped sites. */
  group?: DistrictGroup;
}

export default function EconomyMap({
  filter, onFilter, area, areaRings = null, onSelect, mode, foodBasket, flagships = null, cooperatives = null, whereCtx,
  sectorCounts = {}, layerCounts = new Map(), shownTotal = 0, scopeTotal = 0, scopeLabel = 'Rwanda', density = null, colorBy = 'category',
  fieldFilter = null, stats = [],
}: Props) {
  // Fixed for the map's life: a category tab colours by layer, the overview by category.
  const byLayer = colorBy === 'layer';
  const styleOf = (def: LayerDef) => layerStyle(def, mode, byLayer);
  /** A district ring's slice for a layer: the layer itself on a category tab, its category on the overview. */
  const sliceStyle = (key: string) => {
    const def = LAYERS.find((l) => l.key === key)!;
    return byLayer
      ? { key, label: def.title, color: styleOf(def).color }
      : { key: def.sector, label: sectorLabel(def.sector), color: SECTOR_COLORS[def.sector][mode] };
  };
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const densityRef = useRef(density);
  densityRef.current = density;
  const host = useRef<HTMLDivElement>(null);
  /** The map's whole box: what the expand button shows full screen. */
  const boxRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MapView | null>(null);
  const pointLayers = useRef(new Map<string, FeatureLayer | GeoJSONLayer>());
  const districtsRef = useRef<FeatureLayer | null>(null);
  const maskRef = useRef<GraphicsLayer | null>(null);
  const basketOutlineRef = useRef<FeatureLayer | null>(null);
  /** The flagship places' fill and edge layers (their stars are in pointLayers). */
  const flagshipAreas = useRef<GeoJSONLayer[]>([]);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const areaRef = useRef(area);
  areaRef.current = area;
  const focusRef = useRef<GraphicsLayer | null>(null);
  const areaMaskRef = useRef<ReturnType<typeof createAreaMask> | null>(null);
  /** One circle per district with its number of sites (national and province views). */
  const groupLayerRef = useRef<GraphicsLayer | null>(null);
  /** District names, fitted to their districts (above the circles). */
  const nameLayerRef = useRef<GraphicsLayer | null>(null);
  /** Metres per pixel once the map is still: names and circles are fitted to the districts at this zoom. */
  const [resolution, setResolution] = useState(0);
  /** The map's width (names grow with it), and whether a picture is being taken (names larger still). */
  const [viewWidth, setViewWidth] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [shapes, setShapes] = useState<DistrictShape[] | null>(null);
  /** Zoomed in past GROUP_MIN_SCALE: the sites show instead of the district circles. */
  const [zoomedIn, setZoomedIn] = useState(false);
  const grouped = !zoomedIn && groupsOn({ area, density: !!density, fieldFilter: !!fieldFilter, hasStats: stats.length > 0 });
  const groups = useMemo(
    () => (grouped ? districtGroups(stats, (k) => layerShown(filter, k), area?.level === 'province' ? area.districtIds : null, whereCtx.names) : []),
    [grouped, stats, filter, area, whereCtx.names],
  );
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const [failedLayers, setFailedLayers] = useState<string[]>([]);
  const [basemapId, setBasemapId] = useState<string>(DEFAULT_BASEMAP);
  const [clustered, setClustered] = useState(true);
  const [showDistricts, setShowDistricts] = useState(true);
  const [hover, setHover] = useState<Hover | null>(null);
  // The filter panel lives in the map's own top-left column, under zoom and Home; React renders into it.
  const [panelHost] = useState(() => {
    const el = document.createElement('div');
    el.style.pointerEvents = 'auto';
    return el;
  });

  // View, district outlines and the service point layers: created once.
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
      const layer = new FeatureLayer({
        url: layerUrl(layerPath(def)),
        definitionExpression: layerWhere(def, null, whereCtx),
        title: def.title,
        outFields: [...new Set([...(popupFor(def).outFields ?? []),...(def.nameField ? [def.nameField] : [])])],
        popupTemplate: popupFor(def),
        renderer: layerRenderer(def, mode, byLayer),
        featureReduction: clusters(styleOf(def).color, clusterable(def)),
        labelingInfo: nameLabels(def),
      });
      layer.load().catch(() => live && setFailedLayers((f) => (f.includes(def.key) ? f : [...f, def.key])));
      pointLayers.current.set(def.key, layer);
      return layer;
    });

    // Shading outside Rwanda: above the district layer, below the points (which stay clickable).
    const mask = createRwandaMask(DEFAULT_BASEMAP);
    maskRef.current = mask.layer;
    // The picked sector, cell or village: tinted, with its outer edge traced in amber; above the mask, under the points.
    const focus = new GraphicsLayer({ title: 'Picked area', listMode: 'hide' });
    focusRef.current = focus;
    // Everything outside a picked area is shaded (under the Rwanda mask, so the border stays crisp).
    const areaMask = createAreaMask(DEFAULT_BASEMAP);
    areaMaskRef.current = areaMask;
    // The district circles sit above every site layer.
    const groupLayer = new GraphicsLayer({ title: 'Sites per district', listMode: 'hide', visible: false });
    groupLayerRef.current = groupLayer;
    const nameLayer = new GraphicsLayer({ title: 'District names', listMode: 'hide' });
    nameLayerRef.current = nameLayer;
    const map = new ArcGISMap({ basemap: makeBasemap(DEFAULT_BASEMAP), layers: [districts, areaMask.layer, mask.layer, focus, ...points, groupLayer, nameLayer] });
    const mv = new MapView({
      container: host.current,
      map,
      extent: new Extent(RWANDA_EXTENT),
      constraints: { lods: VIEW_LODS, minZoom: 7, maxZoom: MAX_ZOOM, snapToZoom: false, rotationEnabled: false, geometry: new Extent(PAN_LIMIT) },
      ui: { components: ['zoom'] },
      highlightOptions: { color: [250, 178, 25, 1], haloOpacity: 1, fillOpacity: 0.08 },
      popup: { dockEnabled: false, dockOptions: { buttonEnabled: false }, visibleElements: { collapseButton: false } },
    });
    viewRef.current = mv;
    const stopControls = addMapControls(mv, (id) => {
      setBasemapId(id);
      mask.restyle(id);
      areaMask.restyle(id);
    }, boxRef.current);
    mv.ui.add(panelHost, 'top-left');
    // Close in, the circles give way to the sites.
    const scaleWatch = reactiveUtils.watch(
      () => mv.scale,
      (s) => live && setZoomedIn(typeof s === 'number' && s > 0 && s < GROUP_MIN_SCALE),
      { initial: true },
    );
    const resolutionWatch = reactiveUtils.watch(
      () => (mv.stationary ? `${mv.resolution}|${mv.width}` : ''),
      (k) => {
        if (!live || !k) return;
        const [r, w] = String(k).split('|').map(Number);
        if (r > 0) setResolution(r);
        if (w > 0) setViewWidth(w);
      },
      { initial: true },
    );

    const pointHit = async (e: { x: number; y: number }) => {
      // Sites first; a flagship place's area counts too (hovering anywhere in it names it).
      const res = await mv.hitTest(e, { include: [...pointLayers.current.values(), ...flagshipAreas.current.slice(0, 1)] });
      const g = res.results.find((r) => r.type === 'graphic');
      return g && 'graphic' in g ? g.graphic : null;
    };
    const defOf = (layer: unknown) =>
      LAYERS.find((l) => pointLayers.current.get(l.key) === layer) ?? (flagshipAreas.current.includes(layer as GeoJSONLayer) ? FLAGSHIP_DEF : undefined);

    const groupHit = async (e: { x: number; y: number }) => {
      if (!groupLayer.visible) return null;
      const res = await mv.hitTest(e, { include: [groupLayer] });
      const r = res.results.find((x) => x.type === 'graphic');
      const id = r && 'graphic' in r ? String(r.graphic.attributes?.district_id ?? '') : '';
      return groupsRef.current.find((g) => g.id === id) ?? null;
    };

    // A district's circle picks the district; a cluster zooms in; a site opens its popup; empty district area selects the district.
    const click = mv.on('click', async (e) => {
      const group = await groupHit(e).catch(() => null);
      if (group) {
        e.stopPropagation();
        selectRef.current(group.id);
        return;
      }
      const hit = await mv.hitTest(e);
      const graphics = hit.results.filter((r) => r.type === 'graphic');
      const point = graphics.find((r) => 'graphic' in r && r.graphic.layer !== districts && r.graphic.layer !== mask.layer && r.graphic.layer !== focus &&
        r.graphic.layer !== basketOutlineRef.current && r.graphic.layer !== flagshipAreas.current[1]);
      if (point && 'graphic' in point) {
        if (point.graphic.isAggregate) {
          e.stopPropagation();
          mv.goTo({ target: point.graphic.geometry, zoom: mv.zoom + 2 }, { duration: 500 }).catch(() => undefined);
        }
        return;
      }
      e.stopPropagation();
      const d = graphics.find((r) => 'graphic' in r && r.graphic.layer === districts);
      const id = d && 'graphic' in d ? String(d.graphic.attributes?.district_id ?? '') : null;
      const current = areaRef.current;
      // Inside a picked sector, cell or village's own district a click keeps the pick; elsewhere it picks that district.
      if (id && current && current.code.length > 2 && current.code.startsWith(id)) return;
      selectRef.current(id && id !== current?.code ? id : null);
    });

    let frame = 0;
    const move = mv.on('pointer-move', (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(async () => {
        if (groupLayer.visible) {
          const g = await groupHit(e).catch(() => null);
          if (host.current) host.current.style.cursor = g ? 'pointer' : '';
          return setHover(g ? { x: e.x, y: e.y, title: g.name, sector: 'trade', color: '', layer: '', count: null, group: g } : null);
        }
        const dens = densityRef.current;
        if (dens) {
          const res = await mv.hitTest(e, { include: [districts] }).catch(() => null);
          const r = res?.results.find((x) => x.type === 'graphic');
          const id = r && 'graphic' in r ? String(r.graphic.attributes?.district_id ?? '') : '';
          const d = dens.data.get(id);
          if (host.current) host.current.style.cursor = d ? 'pointer' : '';
          return setHover(d ? { x: e.x, y: e.y, title: d.name, sector: 'trade', color: '', layer: '', count: null, district: d } : null);
        }
        const g = await pointHit(e).catch(() => null);
        const def = g ? defOf(g.layer) : undefined;
        if (host.current) host.current.style.cursor = g ? 'pointer' : '';
        if (!g || !def) return setHover(null);
        const name = def.nameField ? String(g.attributes?.[def.nameField] ?? '').trim() : '';
        setHover({
          x: e.x,
          y: e.y,
          title: g.isAggregate ? def.title : name || def.title,
          sector: def.sector,
          color: layerStyle(def, modeRef.current, byLayer).color,
          layer: def.title,
          count: g.isAggregate ? Number(g.attributes?.cluster_count ?? 0) : null,
        });
      });
    });
    const leave = mv.on('pointer-leave', () => setHover(null));

    return () => {
      live = false;
      cancelAnimationFrame(frame);
      scaleWatch.remove();
      resolutionWatch.remove();
      stopControls();
      click.remove();
      move.remove();
      leave.remove();
      mv.ui.remove?.(panelHost);
      mv.destroy();
      viewRef.current = null;
      pointLayers.current.clear();
      districtsRef.current = null;
      maskRef.current = null;
      basketOutlineRef.current = null;
      flagshipAreas.current = [];
      focusRef.current = null;
      areaMaskRef.current = null;
      groupLayerRef.current = null;
      nameLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The food basket sites arrive separately (about 13,000 rows); add them once: their outlines close up,
  // and a point per site (clusters further out) that carries the popup.
  useEffect(() => {
    const mv = viewRef.current;
    if (!mv || !foodBasket || pointLayers.current.has('food-basket')) return;
    const def = LAYERS.find((l) => l.source.kind === 'foodBasket')!;
    const outline = new FeatureLayer({
      url: layerUrl(`${EXTRA_SERVICES.foodBasket}/0`),
      title: 'Food basket site outlines',
      outFields: [],
      popupEnabled: false,
      minScale: OUTLINE_MIN_SCALE,
      definitionExpression: basketOutlineWhere(areaRef.current),
      visible: layerShown(filter, def.key),
      renderer: new SimpleRenderer({
        symbol: new SimpleFillSymbol({ color: [...hexRgb(SECTOR_COLORS.agriculture.light), 0.22], outline: { color: [255, 255, 255, 0.9], width: 1.25 } }),
      }),
    });
    outline.load().catch(() => undefined); // the points still show without the outlines
    basketOutlineRef.current = outline;
    const url = URL.createObjectURL(new Blob([toMapGeoJson(foodBasket)], { type: 'application/geo+json' }));
    const layer = new GeoJSONLayer({
      url,
      title: def.title,
      outFields: ['*'],
      popupTemplate: popupFor(def),
      renderer: layerRenderer(def, mode, byLayer),
      featureReduction: clusters(styleOf(def).color, clustered),
      labelingInfo: nameLabels(def),
      definitionExpression: basketPointWhere(areaRef.current),
      visible: layerShown(filter, def.key),
    });
    pointLayers.current.set(def.key, layer);
    // Just above the mask, with the other point layers; the outlines under the points.
    const maskAt = maskRef.current ? mv.map?.layers.indexOf(maskRef.current) ?? 0 : 0;
    mv.map?.add(outline, maskAt + 1);
    mv.map?.add(layer, maskAt + 2);
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foodBasket]);

  // Agriculture cooperatives: drawn from the layer's x/y fields (its own geometry is shifted), clustered further out.
  useEffect(() => {
    const mv = viewRef.current;
    if (!mv || !cooperatives || pointLayers.current.has('cooperatives')) return;
    const def = COOP_DEF;
    const url = URL.createObjectURL(new Blob([JSON.stringify(cooperatives.geo)], { type: 'application/geo+json' }));
    const layer = new GeoJSONLayer({
      url,
      title: def.title,
      // The area filter below district level goes by object id.
      objectIdField: 'objectid',
      outFields: ['*'],
      popupTemplate: popupFor(def),
      renderer: layerRenderer(def, mode, byLayer),
      featureReduction: clusters(styleOf(def).color, clustered),
      labelingInfo: nameLabels(def),
      definitionExpression: layerWhere(def, areaRef.current, whereCtx),
      visible: layerShown(filter, def.key) && !densityRef.current,
    });
    pointLayers.current.set(def.key, layer);
    const maskAt = maskRef.current ? mv.map?.layers.indexOf(maskRef.current) ?? 0 : 0;
    mv.map?.add(layer, maskAt + 1);
    return () => URL.revokeObjectURL(url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cooperatives]);

  // Flagship sites have no coordinates: each place that holds any (the sector it names, or its district) is drawn
  // as its outer edge (unshaded), under one star per place carrying the number of sites. Stars sit on top of
  // everything and are never clustered, so each place stays visible from the national view.
  useEffect(() => {
    const mv = viewRef.current;
    if (!mv || !flagships || pointLayers.current.has('flagships')) return;
    const def = FLAGSHIP_DEF;
    const where = layerWhere(def, areaRef.current, whereCtx);
    const visible = layerShown(filter, def.key) && !densityRef.current;
    const blob = (geo: unknown) => URL.createObjectURL(new Blob([JSON.stringify(geo)], { type: 'application/geo+json' }));
    const urls = [blob(flagships.areas), blob(flagships.edges), blob(flagships.geo)];
    const fill = new GeoJSONLayer({
      url: urls[0], title: `${def.title} (areas)`, outFields: ['*'], popupTemplate: flagshipPopup(), renderer: flagshipFillRenderer(styleOf(def).color),
      definitionExpression: where, visible, listMode: 'hide',
    });
    const edge = new GeoJSONLayer({
      url: urls[1], title: `${def.title} (outlines)`, outFields: ['level'], popupEnabled: false, renderer: flagshipEdgeRenderer(styleOf(def).color),
      definitionExpression: where, visible, listMode: 'hide',
    });
    const stars = new GeoJSONLayer({
      url: urls[2],
      title: def.title,
      outFields: ['*'],
      popupTemplate: flagshipPopup(),
      renderer: layerRenderer(def, mode, byLayer),
      labelingInfo: [...flagshipCountLabel, ...nameLabels(def)],
      definitionExpression: where,
      visible,
    });
    flagshipAreas.current = [fill, edge];
    pointLayers.current.set(def.key, stars);
    // The areas just above the mask, under every other layer's sites; the stars on top.
    const maskAt = maskRef.current ? mv.map?.layers.indexOf(maskRef.current) ?? 0 : 0;
    mv.map?.add(fill, maskAt + 1);
    mv.map?.add(edge, maskAt + 2);
    mv.map?.add(stars);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flagships]);

  // Visibility follows the filter (panel and category chips).
  useEffect(() => {
    // The density view shades districts instead of drawing the sites; across Rwanda or a province the sites
    // are grouped into one circle per district.
    const sites = !density && !grouped;
    if (groupLayerRef.current) groupLayerRef.current.visible = grouped;
    for (const def of LAYERS) {
      const layer = pointLayers.current.get(def.key);
      if (layer) layer.visible = sites && layerShown(filter, def.key);
    }
    if (basketOutlineRef.current) basketOutlineRef.current.visible = sites && layerShown(filter, 'food-basket');
    for (const l of flagshipAreas.current) l.visible = sites && layerShown(filter, FLAGSHIP_DEF.key);
    setHover(null);
  }, [filter, foodBasket, flagships, cooperatives, !density, grouped]); // eslint-disable-line react-hooks/exhaustive-deps

  // District outlines, for the names, the circles and the shading outside a picked area: fetched once.
  useEffect(() => {
    let live = true;
    districtShapesOnce().then((s) => live && setShapes(s)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  // District names, each sized to fit inside its district at the current zoom, so every district (Nyarugenge too)
  // is named on screen and in an exported picture. While the sites are grouped, each district's circles (one per
  // sub-category; on the overview, per category) sit with its name under them, the whole group shrunk to fit
  // inside the district. Names are on a layer above the circles, so a neighbour's circle never covers one.
  const showNames = grouped || showDistricts || !!density;
  useEffect(() => {
    const circles = groupLayerRef.current;
    const names = nameLayerRef.current;
    if (!circles || !names) return;
    circles.removeAll();
    names.removeAll();
    // Close in (past 1:60,000) the district is the whole view: its name would only cover the sites.
    if (!shapes || resolution <= 0 || !showNames || (!grouped && resolution < 16)) return;
    const nameMax = labelMaxPx(viewWidth, exporting) * 0.9;
    const nameMin = labelMinPx(exporting);
    const name = (s: DistrictShape) => String(s.name || whereCtx.names.get(s.id) || '').toUpperCase();
    const nameSymbol = (text: string, size: number, y = 0, angle = 0) => new TextSymbol({
      text, angle, color: '#ffffff', haloColor: [0, 0, 0, 0.75], haloSize: size < 7 ? 0.9 : size > 14 ? 1.8 : 1.25,
      verticalAlignment: y ? 'top' : 'middle', horizontalAlignment: 'center', yoffset: `${y}px`,
      font: { family: 'Noto Sans', size: `${size}px`, weight: 'bold' },
    });
    if (!grouped) {
      const ids = area ? new Set(area.districtIds) : null;
      // A district too small for its name (Nyarugenge) gets it beside the district, with a pointer.
      const items = shapes.filter((s) => !ids || ids.has(s.id)).map((s) => ({ id: s.id, rings: s.rings, lines: [name(s)] }));
      names.addMany(districtLabelGraphics(items, resolution, { max: nameMax, min: nameMin }));
      return;
    }
    const where = new Map(shapes.map((s) => [s.id, s]));
    const perDistrict = groups.map((grp) => ({ grp, slices: groupSlices(grp, sliceStyle) }));
    // One scale for every circle on the map, so equal sizes mean equal numbers across districts and sub-categories
    // (before a small district shrinks its group to fit).
    const max = Math.max(0, ...perDistrict.flatMap((d) => d.slices.map((s) => s.count)));
    for (const { grp, slices } of perDistrict) {
      const shape = where.get(grp.id);
      const room = shape ? districtRoom(shape.rings, resolution) : null;
      if (!shape || !room) continue;
      const at = new Point({ longitude: room.at[0], latitude: room.at[1] });
      const attributes = { district_id: grp.id };
      const text = name(shape) || grp.name.toUpperCase();
      const fit = fitGroup(slices.map((s) => bubbleSize(s.count, max)), bubbleLayout, text, room, undefined, { max: nameMax * 0.85, min: nameMin });
      circles.addMany(slices.map((s, i) => new Graphic({
        geometry: at, attributes,
        symbol: new PictureMarkerSymbol({
          url: svgDataUrl(bubbleSvg(s.color, s.count < 10_000 ? fmt(s.count) : compact(s.count), fit.sizes[i])),
          width: `${fit.sizes[i]}px`, height: `${fit.sizes[i]}px`,
          xoffset: `${fit.offsets[i][0]}px`, yoffset: `${fit.offsets[i][1]}px`,
        }),
      })));
      names.add(new Graphic({ geometry: at, attributes, symbol: nameSymbol(text, fit.nameFont, fit.nameY) }));
    }
  }, [grouped, groups, shapes, mode, resolution, viewWidth, exporting, showNames, area?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  // Only the picked area's districts are drawn; everything outside the area is shaded.
  useEffect(() => {
    const d = districtsRef.current;
    if (d) d.definitionExpression = districtsShownWhere(area);
    const mask = areaMaskRef.current;
    if (!mask) return;
    if (!area) {
      mask.set(null);
      return;
    }
    if (area.level !== 'province' && area.level !== 'district' && areaRings?.length) {
      mask.set(areaRings);
      return;
    }
    if (!shapes) return;
    const ids = new Set(area.districtIds);
    mask.set(shapes.filter((s) => ids.has(s.id)).flatMap((s) => s.rings));
  }, [area?.code, areaRings, shapes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Zoom to what the filter shows (as in School_report): a sector mapped only in Kigali flies to Kigali.
  // Not on first load, and not while a district is picked (the district frames the view then).
  const firstFilter = useRef(true);
  useEffect(() => {
    if (firstFilter.current) {
      firstFilter.current = false;
      return;
    }
    const mv = viewRef.current;
    if (!mv || area || density) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const shown = LAYERS.filter((d) => layerShown(filter, d.key)).map((d) => pointLayers.current.get(d.key)).filter((l) => !!l);
      if (!shown.length) return;
      const extents = await Promise.all(shown.map((l) => {
        const q = l.createQuery();
        q.outSpatialReference = mv.spatialReference;
        return l.queryExtent(q).then((r) => (r.count ? r.extent : null)).catch(() => null);
      }));
      const found = extents.filter((x): x is Extent => !!x);
      if (cancelled || !found.length) return;
      const all = found.reduce((a, b) => a.union(b));
      const target = all.width < 1 && all.height < 1 ? { center: all.center, zoom: 15 } : all.expand(1.2);
      mv.goTo(target, { duration: 700 }).catch(() => undefined);
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Area filter on every point layer. Layers filtered by location below district level wait for their ids
  // (until then they show nothing rather than the whole country).
  useEffect(() => {
    for (const def of LAYERS) {
      const layer = pointLayers.current.get(def.key);
      if (!layer) continue;
      const where = def.source.kind === 'foodBasket' ? basketPointWhere(area) : layerWhere(def, area, whereCtx);
      layer.definitionExpression = fieldFilter?.layer === def.key ? `(${where}) AND (${valuesWhere(fieldFilter.field, fieldFilter.values)})` : where;
    }
    if (basketOutlineRef.current) basketOutlineRef.current.definitionExpression = basketOutlineWhere(area);
    // A flagship place shows while the picked area holds it (a district-only place is not shown inside one sector).
    for (const l of flagshipAreas.current) l.definitionExpression = layerWhere(FLAGSHIP_DEF, area, whereCtx);
  }, [area, foodBasket, flagships, cooperatives, whereCtx, fieldFilter?.layer, fieldFilter?.field, fieldFilter?.values.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  // Theme and clustering: symbol colours and grouping (flagship stars are never grouped).
  useEffect(() => {
    for (const def of LAYERS) {
      const layer = pointLayers.current.get(def.key);
      if (!layer) continue;
      layer.renderer = layerRenderer(def, mode, byLayer);
      layer.featureReduction = clusters(styleOf(def).color, clustered && clusterable(def));
    }
    const [fill, edge] = flagshipAreas.current;
    if (fill) fill.renderer = flagshipFillRenderer(styleOf(FLAGSHIP_DEF).color);
    if (edge) edge.renderer = flagshipEdgeRenderer(styleOf(FLAGSHIP_DEF).color);
  }, [mode, clustered, foodBasket, flagships, cooperatives]);

  // District outlines, or the density shading.
  const style = useMemo(
    () => (density ? densityStyle(density.data, density.measure, mode, { color: [255, 255, 255, 0.9], width: 1 }) : null),
    [density?.data, density?.measure, mode], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    const d = districtsRef.current;
    if (!d) return;
    if (style) {
      d.renderer = style.renderer;
      return;
    }
    // Light outlines over imagery and the dark canvas, slate over the light basemaps.
    const line = isDarkBasemap(basemapId) ? [255, 255, 255] : [71, 85, 105];
    const outline = { color: [...line, showDistricts ? 0.75 : 0], width: 1 };
    d.renderer = new SimpleRenderer({ symbol: new SimpleFillSymbol({ color: [0, 0, 0, 0], outline }) });
  }, [basemapId, showDistricts, style?.renderer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Highlight and frame the picked area: a province's or a district's shapes from the district layer;
  // a sector, cell or village from its village outlines, tinted, with its outer edge traced.
  const areaCode = area?.code ?? null;
  useEffect(() => {
    const mv = viewRef.current;
    const d = districtsRef.current;
    const focus = focusRef.current;
    if (!mv || !d) return;
    let handle: { remove(): void } | null = null;
    let cancelled = false;
    focus?.removeAll();
    (async () => {
      await mv.when();
      if (!areaCode) {
        mv.goTo(new Extent(RWANDA_EXTENT), { duration: 600 }).catch(() => undefined);
        return;
      }
      if (areaCode.length <= 2) {
        const q = d.createQuery();
        q.where = areaCode.length === 1 ? `district_id LIKE '${areaCode}%'` : districtWhere(areaCode);
        q.returnGeometry = true;
        const res = await d.queryFeatures(q).catch(() => null);
        if (!res?.features.length || cancelled) return;
        const lv = (await mv.whenLayerView(d)) as FeatureLayerView;
        if (cancelled) return;
        handle = lv.highlight(res.features);
        mv.goTo({ target: res.features.map((f) => f.geometry), padding: 30 }, { duration: 600 }).catch(() => undefined);
        return;
      }
      if (!areaRings?.length || !focus) return;
      const fill = new Graphic({
        geometry: new Polygon({ rings: areaRings, spatialReference: { wkid: 4326 } }),
        symbol: new SimpleFillSymbol({ color: [...FOCUS, 0.16], outline: { color: [...FOCUS, 0.35], width: 0.5 } }),
      });
      const edge = new Graphic({
        geometry: new Polyline({ paths: outerEdges(areaRings), spatialReference: { wkid: 4326 } }),
        symbol: new SimpleLineSymbol({ color: [...FOCUS, 1], width: 2.75 }),
      });
      focus.addMany([fill, edge]);
      mv.goTo({ target: fill.geometry, padding: 40 }, { duration: 600 }).catch(() => undefined);
    })();
    return () => {
      cancelled = true;
      handle?.remove();
    };
  }, [areaCode, areaRings]);

  // The exported image's title and legend: the district shading, or the categories (or layers) on show.
  const shownLayers = LAYERS.filter((d) => layerShown(filter, d.key));
  const shownSectors = SECTORS.filter((s) => shownLayers.some((d) => d.sector === s.id));
  const exportTitle = density
    ? `${density.measure === 'total' ? 'Opportunities mapped per district' : 'Opportunities mapped per 10,000 youth'} · ${scopeLabel}`
    : `${byLayer && shownSectors.length === 1 ? shownSectors[0].label : 'Economic opportunities'} mapped · ${scopeLabel}`;
  const exportItems: LegendRow[] = density && style
    ? [...style.classes.map((c, i) => ({ color: style.colors[i], label: c.label })), { color: `rgba(${NONE_FILL.join(',')})`, label: 'None mapped' }]
    : byLayer
      ? shownLayers.map((d) => ({ color: styleOf(d).color, label: `${d.title}${layerCounts.has(d.key) ? ` (${fmt(layerCounts.get(d.key)!)})` : ''}`, shape: 'dot' as const }))
      : shownSectors.map((s) => ({ color: SECTOR_COLORS[s.id][mode], label: `${s.label}${sectorCounts[s.id] !== undefined ? ` (${fmt(sectorCounts[s.id]!)})` : ''}`, shape: 'dot' as const }));

  return (
    <div ref={boxRef} className="relative h-full min-h-[420px] overflow-hidden sm:min-h-[460px] rounded-xl border border-line bg-surface">
      <div ref={host} className="absolute inset-0" aria-label="Map of economic opportunities" />
      <FilterBadge label={area ? scopeLabel : null} onClear={() => onSelect(null)} />
      {failedLayers.length > 0 && (
        <div className="absolute bottom-3 right-3 max-w-[260px] rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-card dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          {failedLayers.length === 1 ? 'One layer' : `${failedLayers.length} layers`} could not be drawn:{' '}
          {failedLayers.map((k) => LAYERS.find((l) => l.key === k)?.title).join(', ')}.
        </div>
      )}

      {hover && (
        <div className="pointer-events-none absolute z-30 max-w-[240px] rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-card"
          style={{ left: Math.min(hover.x + 14, (host.current?.clientWidth ?? 400) - 250), top: hover.y + 14 }}>
          {hover.group ? (
            <>
              <p className="font-semibold text-ink">{hover.group.name}</p>
              <p className="tabular text-ink2"><b className="text-ink">{fmt(hover.group.total)}</b> sites mapped</p>
              <ul className="tabular mt-1 space-y-0.5 text-ink2">
                {hover.group.layers.slice(0, 5).map((l) => (
                  <li key={l.key} className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: sliceStyle(l.key).color }} />
                      <span className="truncate">{l.title}</span>
                    </span>
                    <b className="text-ink">{fmt(l.count)}</b>
                  </li>
                ))}
                {hover.group.layers.length > 5 && <li className="text-muted">+ {hover.group.layers.length - 5} more</li>}
              </ul>
              <p className="mt-1 text-muted">Click to see this district's sites</p>
            </>
          ) : hover.district ? (
            <>
              <p className="font-semibold text-ink">{hover.district.name}</p>
              <p className="tabular text-ink2"><b className="text-ink">{fmt(hover.district.count)}</b> opportunities mapped</p>
              <p className="tabular text-ink2"><b className="text-ink">{fmtDensity(hover.district.youth ? (hover.district.count / hover.district.youth) * PER_YOUTH : 0)}</b> per 10,000 youth · {fmt(hover.district.youth)} youth</p>
              <p className="mt-1 text-muted">Click to filter to this district</p>
            </>
          ) : hover.count !== null ? (
            <>
              <p className="tabular text-sm font-semibold text-ink">{fmt(hover.count)} sites</p>
              <p className="flex items-center gap-1.5 text-ink2">
                <span className="h-2 w-2 rounded-full" style={{ background: hover.color }} />
                {hover.title}
              </p>
              <p className="mt-1 text-muted">Click to zoom in</p>
            </>
          ) : (
            <>
              <p className="font-semibold text-ink">{hover.title}</p>
              <p className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-full" style={{ background: hover.color }} />
                {byLayer ? hover.layer : sectorLabel(hover.sector)}
              </p>
              <p className="mt-1 text-muted">Click for details</p>
            </>
          )}
        </div>
      )}


      {density && style && (
        <div className="absolute bottom-3 left-3 z-20 w-[min(216px,calc(100%-1.5rem))] rounded-xl border border-line bg-card p-2.5 text-xs text-ink2 shadow-[0_8px_24px_rgba(15,23,42,0.18)]">
          <p className="font-semibold text-ink">{density.measure === 'total' ? 'Opportunities per district' : 'Opportunities per 10,000 youth'}</p>
          <div className="mt-1.5 flex gap-0.5 rounded-md bg-surface p-0.5" role="radiogroup" aria-label="Shade districts by">
            {([['perYouth', 'Per youth'], ['total', 'Total']] as const).map(([m, label]) => (
              <button key={m} type="button" role="radio" aria-checked={density.measure === m} onClick={() => density.onMeasure(m)}
                className={`flex-1 whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium ${density.measure === m ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
                {label}
              </button>
            ))}
          </div>
          <ul className="mt-2 space-y-1">
            {[...style.classes].reverse().map((c, i) => (
              <li key={c.label} className="tabular flex items-center gap-2">
                <span className="h-3 w-4 shrink-0 rounded-sm" style={{ background: style.colors[style.classes.length - 1 - i] }} />{c.label}
              </li>
            ))}
            <li className="flex items-center gap-2 text-muted">
              <span className="h-3 w-4 shrink-0 rounded-sm" style={{ background: `rgba(${NONE_FILL.join(',')})` }} />None mapped
            </li>
          </ul>
          <p className="mt-2 text-[10.5px] leading-snug text-muted">Pick a category above to see its sites on the map.</p>
        </div>
      )}

      <MapExport view={() => viewRef.current} prepare={() => { setExporting(true); return () => setExporting(false); }} title={exportTitle}
        subtitle={density ? undefined : `${fmt(shownTotal)} sites on the map${grouped ? ', grouped per district' : ''}`}
        legend={{ items: exportItems, note: density ? 'Opportunities as mapped: a light district may have few records, not few opportunities.' : undefined }} />

      {createPortal(
        <EconomyFilterPanel filter={filter} onChange={onFilter} sectorCounts={sectorCounts} layerCounts={layerCounts}
          shown={shownTotal} total={scopeTotal} scopeLabel={scopeLabel} failed={failedLayers} mode={mode}
          clustered={clustered} onClustered={setClustered} showDistricts={showDistricts} onShowDistricts={setShowDistricts}
          styleOf={byLayer ? styleOf : undefined} />,
        panelHost,
      )}
    </div>
  );
}
