import MapExport from './MapExport';
import { useEffect, useRef, useState } from 'react';
import '../lib/arcgis';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Extent from '@arcgis/core/geometry/Extent';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import type { Centre } from '../data/youthCenters';
import { fmt, pct } from '../lib/format';
import type { Mode } from '../theme';
import { DEFAULT_BASEMAP, MAX_ZOOM, PAN_LIMIT, RWANDA_EXTENT, VIEW_LODS, makeBasemap } from './basemap';
import { addMapControls } from './controls';
import { createAreaMask, createRwandaMask } from './rwandaMask';
import FilterBadge from './FilterBadge';
import { districtShapesOnce } from '../lib/api';

export interface CentrePoint extends Centre {
  total: number;
  female: number;
  male: number;
  /** In the picked province or district (or nothing is picked). */
  inScope: boolean;
}

const COLOR = { light: [37, 99, 235], dark: [96, 165, 250] } as const;

/** Every centre is the same point; attendances are in its tooltip. */
const POINT_SIZE = 10;

/** Youth centres as points; only the centres in the picked area are drawn. */
export default function CentresMap({ points, mode, onPickDistrict, exportTitle = 'Youth centres', scopeIds = null, filterLabel = null, onClearFilter }: {
  points: CentrePoint[]; mode: Mode; onPickDistrict?: (district: string) => void;
  /** Title of the exported image, e.g. "Youth centres · Kigali · 2023–24". */
  exportTitle?: string;
  /** The districts of the picked province or district (null: all of Rwanda); everything else is shaded. */
  scopeIds?: string[] | null;
  /** What the map is filtered to, for its badge ("Kigali", "Gasabo district"). */
  filterLabel?: string | null;
  onClearFilter?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MapView | null>(null);
  const layerRef = useRef<GraphicsLayer | null>(null);
  const pickRef = useRef(onPickDistrict);
  pickRef.current = onPickDistrict;
  const pointsRef = useRef(points);
  pointsRef.current = points;
  const [hover, setHover] = useState<{ x: number; y: number; c: CentrePoint } | null>(null);
  const areaMaskRef = useRef<ReturnType<typeof createAreaMask> | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const layer = new GraphicsLayer({ title: 'Youth centres' });
    const mask = createRwandaMask(DEFAULT_BASEMAP);
    const areaMask = createAreaMask(DEFAULT_BASEMAP);
    areaMaskRef.current = areaMask;
    const map = new ArcGISMap({ basemap: makeBasemap(DEFAULT_BASEMAP), layers: [areaMask.layer, mask.layer, layer] });
    const view = new MapView({
      container: host.current,
      map,
      extent: new Extent(RWANDA_EXTENT),
      constraints: { lods: VIEW_LODS, minZoom: 7, maxZoom: MAX_ZOOM, snapToZoom: false, rotationEnabled: false, geometry: new Extent(PAN_LIMIT) },
      ui: { components: ['zoom'] },
      popupEnabled: false,
    });
    viewRef.current = view;
    layerRef.current = layer;
    const stop = addMapControls(view, (id) => {
      mask.restyle(id);
      areaMask.restyle(id);
    }, boxRef.current);
    const hit = async (e: { x: number; y: number }) => {
      const r = await view.hitTest(e, { include: [layer] });
      const g = r.results.find((x) => x.type === 'graphic');
      const id = g && 'graphic' in g ? String(g.graphic.attributes?.id ?? '') : '';
      return pointsRef.current.find((p) => p.id === id) ?? null;
    };
    const move = view.on('pointer-move', async (e) => {
      const c = await hit(e);
      if (host.current) host.current.style.cursor = c ? 'pointer' : 'default';
      setHover(c ? { x: e.x, y: e.y, c } : null);
    });
    const leave = view.on('pointer-leave', () => setHover(null));
    const click = view.on('click', async (e) => {
      const c = await hit(e);
      if (c) pickRef.current?.(c.district);
    });
    return () => {
      stop();
      move.remove();
      leave.remove();
      click.remove();
      view.destroy();
      viewRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Everything outside the picked province or district is shaded (after the view exists: effects run in order).
  const scopeKey = scopeIds?.join(',') ?? '';
  useEffect(() => {
    const mask = areaMaskRef.current;
    if (!mask) return;
    if (!scopeIds?.length) {
      mask.set(null);
      return;
    }
    let cancelled = false;
    const ids = new Set(scopeIds);
    districtShapesOnce()
      .then((shapes) => !cancelled && mask.set(shapes.filter((s) => ids.has(s.id)).flatMap((s) => s.rings)))
      .catch(() => !cancelled && mask.set(null));
    return () => {
      cancelled = true;
    };
  }, [scopeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const shown = points.filter((p) => p.inScope);
    const [r, g, b] = COLOR[mode];
    layer.removeAll();
    // Only the centres in the picked province or district, one point each.
    for (const p of shown) {
      if (p.lon === null || p.lat === null) continue;
      layer.add(new Graphic({
        geometry: new Point({ longitude: p.lon, latitude: p.lat }),
        attributes: { id: p.id },
        symbol: new SimpleMarkerSymbol({
          style: 'circle',
          size: POINT_SIZE,
          color: [r, g, b, 0.85],
          outline: { color: [255, 255, 255, 1], width: 1.5 },
        }),
      }));
    }
    // Zoom to the centres in scope when an area is picked.
    const view = viewRef.current;
    const scoped = points.filter((p) => p.inScope && p.lon !== null && p.lat !== null);
    if (view && scoped.length && scoped.length < points.length) {
      const xs = scoped.map((p) => p.lon!);
      const ys = scoped.map((p) => p.lat!);
      const pad = 0.12;
      view.goTo(new Extent({ xmin: Math.min(...xs) - pad, ymin: Math.min(...ys) - pad, xmax: Math.max(...xs) + pad, ymax: Math.max(...ys) + pad, spatialReference: { wkid: 4326 } }), { duration: 600 }).catch(() => undefined);
    } else if (view) {
      view.goTo(new Extent(RWANDA_EXTENT), { duration: 600 }).catch(() => undefined);
    }
  }, [points, mode]);

  const unmapped = points.filter((p) => p.inScope && p.lat === null).length;

  return (
    <div ref={boxRef} className="relative h-full min-h-[340px] overflow-hidden rounded-xl border border-line bg-surface sm:min-h-[420px]">
      <div ref={host} className="absolute inset-0" />
      <FilterBadge label={filterLabel} onClear={onClearFilter} />
      {hover && (
        <div className="pointer-events-none absolute z-10 min-w-[200px] rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-card"
          style={{ left: Math.min(hover.x + 14, (host.current?.clientWidth ?? 400) - 220), top: hover.y + 14 }}>
          <p className="text-sm font-semibold text-ink">{hover.c.name}</p>
          <p className="text-muted">{[hover.c.sector, hover.c.district, hover.c.province].filter(Boolean).join(' · ')}</p>
          <div className="tabular mt-1.5 space-y-0.5 text-ink2">
            <p className="flex justify-between gap-4"><span>Attendances</span><b className="text-ink">{hover.c.total ? fmt(hover.c.total) : 'No reports'}</b></p>
            {hover.c.male + hover.c.female > 0 && (
              <p className="flex justify-between gap-4"><span>Young women</span><b className="text-ink">{pct(hover.c.female, hover.c.male + hover.c.female)}</b></p>
            )}
          </div>
          <p className="mt-1 text-[10.5px] text-muted">Click to filter to {hover.c.district}</p>
        </div>
      )}
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-line bg-card/95 px-3 py-2 text-[11px] text-ink2 shadow-card">
        <p className="font-semibold text-ink">Youth centres</p>
        <p className="text-muted">Hover a centre for its attendances{unmapped ? ` · ${unmapped} without a position` : ''}</p>
      </div>
      <MapExport view={() => viewRef.current} title={exportTitle}
        legend={{ items: [{ color: `rgb(${COLOR[mode].join(',')})`, label: 'Youth centre', shape: 'dot' }], note: unmapped ? `${unmapped} centres without a position` : undefined }} />
    </div>
  );
}
