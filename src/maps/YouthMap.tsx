import { useEffect, useMemo, useRef, useState } from 'react';
import '../lib/arcgis';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import ClassBreaksRenderer from '@arcgis/core/renderers/ClassBreaksRenderer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import Extent from '@arcgis/core/geometry/Extent';
import type FeatureLayerView from '@arcgis/core/views/layers/FeatureLayerView';
import { SERVICES, layerUrl } from '../lib/api';
import { districtWhere } from '../config/sectors';
import { classBreaks, type District } from '../data/youth';
import { compact, fmt, pct } from '../lib/format';
import { COLORS, type Mode } from '../theme';
import { RWANDA_EXTENT, loadBasemapChoice, makeBasemap } from './basemap';
import { addMapControls } from './controls';

export type YouthMetric = 'total' | 'youthPct';

interface Props {
  districts: District[];
  metric: YouthMetric;
  selected: string | null;
  /** Province shown on the map, or 'all'. */
  province: string;
  onSelect: (id: string | null) => void;
  mode: Mode;
}

/** Map filter for one province, by district id (ids are two digits, so this is safe SQL). */
export function provinceWhere(province: string, districts: District[]): string {
  if (province === 'all') return '1=1';
  const ids = districts.filter((d) => d.province === province && /^\d{2}$/.test(d.id)).map((d) => `'${d.id}'`);
  return ids.length ? `district_id IN (${ids.join(',')})` : '1=1';
}

const FIELD: Record<YouthMetric, string> = { total: 'total_youth_number', youthPct: 'youth_percentage' };

function buildRenderer(values: number[], metric: YouthMetric, mode: Mode) {
  const ramp = COLORS[mode].accentScale;
  const breaks = classBreaks(values);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const edges = [min, ...breaks, max];
  const outline = { color: mode === 'dark' ? [11, 17, 32, 0.9] : [255, 255, 255, 0.95], width: 0.8 };
  return {
    renderer: new ClassBreaksRenderer({
      field: FIELD[metric],
      classBreakInfos: ramp.map((color, i) => ({
        minValue: edges[i],
        maxValue: i === ramp.length - 1 ? max + 1 : edges[i + 1],
        symbol: new SimpleFillSymbol({ color, outline }),
      })),
    }),
    edges,
  };
}

export default function YouthMap({ districts, metric, selected, province, onSelect, mode }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MapView | null>(null);
  const layerRef = useRef<FeatureLayer | null>(null);
  const lvRef = useRef<FeatureLayerView | null>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [hover, setHover] = useState<{ x: number; y: number; id: string } | null>(null);
  const [failed, setFailed] = useState(false);

  const byId = useMemo(() => new Map(districts.map((d) => [d.id, d])), [districts]);
  const values = useMemo(() => districts.map((d) => (metric === 'total' ? d.total : d.youthPct)), [districts, metric]);
  const { renderer, edges } = useMemo(() => buildRenderer(values.length ? values : [0], metric, mode), [values, metric, mode]);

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
      definitionExpression: provinceWhere(province, districts),
    });
    const map = new ArcGISMap({ basemap: makeBasemap(loadBasemapChoice()), layers: [layer] });
    const view = new MapView({
      container: host.current,
      map,
      extent: new Extent(RWANDA_EXTENT),
      constraints: { minZoom: 7, snapToZoom: false },
      ui: { components: ['zoom'] },
      highlightOptions: { color: [37, 99, 235, 1], haloOpacity: 1, fillOpacity: 0.12 },
      popupEnabled: false,
    });
    viewRef.current = view;
    layerRef.current = layer;
    const stopControls = addMapControls(view);
    // A view torn down by unmount (or React StrictMode's dev double mount) rejects its loads; that is not a failure.
    let live = true;
    view.whenLayerView(layer).then((lv) => live && (lvRef.current = lv as FeatureLayerView)).catch(() => live && setFailed(true));
    layer.load().catch(() => live && setFailed(true));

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
      stopControls();
      move.remove();
      leave.remove();
      click.remove();
      view.destroy();
      viewRef.current = null;
      layerRef.current = null;
      lvRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (layerRef.current) layerRef.current.renderer = renderer;
  }, [renderer]);

  // The province filter applies to the map as well as the charts.
  useEffect(() => {
    if (layerRef.current) layerRef.current.definitionExpression = provinceWhere(province, districts);
  }, [province, districts]);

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

  const hovered = hover ? byId.get(hover.id) : undefined;
  const fmtEdge = (v: number) => (metric === 'total' ? compact(v) : `${v.toFixed(1)}%`);

  return (
    <div className="relative h-full min-h-[420px] overflow-hidden rounded-xl border border-line bg-surface">
      <div ref={host} className="absolute inset-0" />

      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-card/80 p-6 text-center text-sm text-ink2">
          The district map could not be loaded from GeoHub. The charts still use the latest data.
        </div>
      )}

      {hovered && hover && (
        <div className="pointer-events-none absolute z-10 min-w-[180px] rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-card"
          style={{ left: Math.min(hover.x + 14, (host.current?.clientWidth ?? 400) - 200), top: hover.y + 14 }}>
          <p className="text-sm font-semibold text-ink">{hovered.name}</p>
          <p className="text-muted">{hovered.province}</p>
          <div className="tabular mt-1.5 space-y-0.5 text-ink2">
            <p className="flex justify-between gap-4"><span>Youth (16–30)</span><b className="text-ink">{fmt(hovered.total)}</b></p>
            <p className="flex justify-between gap-4"><span>Female</span><b className="text-ink">{pct(hovered.female, hovered.total)}</b></p>
            <p className="flex justify-between gap-4"><span>Youth share</span><b className="text-ink">{hovered.youthPct.toFixed(1)}%</b></p>
          </div>
        </div>
      )}

      <div className="absolute bottom-3 left-3 rounded-lg border border-line bg-card/95 px-3 py-2 text-[11px] text-ink2 shadow-card">
        <p className="mb-1.5 font-semibold text-ink">{metric === 'total' ? 'Youth population' : 'Youth share of population'}</p>
        <div className="flex">
          {COLORS[mode].accentScale.map((c) => (
            <span key={c} className="h-2.5 w-9 first:rounded-l last:rounded-r" style={{ background: c }} />
          ))}
        </div>
        <div className="tabular mt-1 flex justify-between gap-3 text-muted">
          <span>{fmtEdge(edges[0])}</span>
          <span>{fmtEdge(edges[edges.length - 1])}</span>
        </div>
      </div>
    </div>
  );
}
