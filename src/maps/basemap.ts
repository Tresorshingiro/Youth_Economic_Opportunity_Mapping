import Basemap from '@arcgis/core/Basemap';
import WebTileLayer from '@arcgis/core/layers/WebTileLayer';
import TileInfo from '@arcgis/core/layers/support/TileInfo';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';

/**
 * Key-free Esri tile services (services.arcgisonline.com). The vector "basemap
 * styles" need an API key, and CARTO tiles now return an "API key required" watermark.
 */
const ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services';
const COPYRIGHT = 'Esri, Maxar, Earthstar Geographics, HERE, Garmin, © OpenStreetMap contributors';

export type BasemapId = 'satellite' | 'streets' | 'topo' | 'light' | 'dark';

interface BasemapDef {
  id: BasemapId;
  title: string;
  service: string;
  /** Labels and boundaries drawn over imagery. */
  reference?: string;
  /** Needs light outlines and labels on top (imagery, dark canvas). */
  dark: boolean;
  /**
   * The deepest zoom level with real tiles everywhere in Rwanda. Deeper, the service answers with a
   * "Map data not yet available" placeholder; the map stretches this level's tiles instead.
   * Measured over Kigali, Nyagatare, Kirehe, Nyamasheke and Nyaruguru (Dec 2026).
   */
  maxLevel: number;
}

export const BASEMAPS: BasemapDef[] = [
  { id: 'satellite', title: 'Imagery', service: 'World_Imagery', reference: 'Reference/World_Boundaries_and_Places', dark: true, maxLevel: 18 },
  { id: 'streets', title: 'Streets', service: 'World_Street_Map', dark: false, maxLevel: 17 },
  { id: 'topo', title: 'Topographic', service: 'World_Topo_Map', dark: false, maxLevel: 17 },
  { id: 'light', title: 'Light gray', service: 'Canvas/World_Light_Gray_Base', dark: false, maxLevel: 16 },
  { id: 'dark', title: 'Dark gray', service: 'Canvas/World_Dark_Gray_Base', dark: true, maxLevel: 16 },
];

export const DEFAULT_BASEMAP: BasemapId = 'satellite';

/** The closest the maps zoom (about 1:2,000): sites are readable one by one, whatever the basemap. */
export const MAX_ZOOM = 18;

const WEB_MERCATOR = SpatialReference.WebMercator;
/**
 * The maps' zoom levels, fixed (not taken from the basemap, whose tiles stop at different depths), so the
 * zoom limit stays the same when the basemap changes.
 */
export const VIEW_LODS = TileInfo.create({ size: 256, spatialReference: WEB_MERCATOR, numLODs: 24 }).lods;

/** A tile service that stops at `maxLevel`: deeper, its last tiles are stretched rather than requested. */
const tiles = (service: string, maxLevel: number, extra: Partial<__esri.WebTileLayerProperties> = {}) =>
  new WebTileLayer({
    urlTemplate: `${ESRI}/${service}/MapServer/tile/{level}/{row}/{col}`,
    copyright: COPYRIGHT,
    tileInfo: TileInfo.create({ size: 256, spatialReference: WEB_MERCATOR, numLODs: maxLevel + 1 }),
    ...extra,
  });

/** The imagery over Rwanda is dark at national scale: lift it a little so the landscape reads (as in School_report). */
export const IMAGERY_EFFECT = 'brightness(1.12) contrast(1.05) saturate(1.3)';

/**
 * Labels over the imagery only once zoomed in: at national scale they would name
 * the neighbouring countries on top of the shading outside Rwanda.
 */
export const LABELS_MIN_SCALE = 80_000;

export function makeBasemap(id: string): Basemap {
  const def = BASEMAPS.find((b) => b.id === id) ?? BASEMAPS[0];
  return new Basemap({
    id: def.id,
    title: def.title,
    // The services' own /info/thumbnail images are blank placeholders; one real tile (Kigali and the north) previews better.
    thumbnailUrl: `${ESRI}/${def.service}/MapServer/tile/9/258/298`,
    baseLayers: [tiles(def.service, def.maxLevel, def.id === 'satellite' ? { effect: IMAGERY_EFFECT } : {})],
    // The labels layer answers with empty tiles where it has nothing, never a placeholder: it can go as deep as the map.
    ...(def.reference ? { referenceLayers: [tiles(def.reference, MAX_ZOOM, { minScale: LABELS_MIN_SCALE })] } : {}),
  });
}

export const isDarkBasemap = (id: string | undefined) => BASEMAPS.find((b) => b.id === id)?.dark ?? false;

/** Rwanda, with a little breathing room: the default view and the Home button. */
export const RWANDA_EXTENT = { xmin: 28.8, ymin: -2.85, xmax: 30.9, ymax: -1.05, spatialReference: { wkid: 4326 } };

/** How far the map may be panned: Rwanda and a narrow margin, so the view never wanders off the country. */
export const PAN_LIMIT = { xmin: 28.7, ymin: -3.0, xmax: 31.05, ymax: -0.9, spatialReference: { wkid: 4326 } };
