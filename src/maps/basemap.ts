import Basemap from '@arcgis/core/Basemap';
import WebTileLayer from '@arcgis/core/layers/WebTileLayer';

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
}

export const BASEMAPS: BasemapDef[] = [
  { id: 'satellite', title: 'Satellite', service: 'World_Imagery', reference: 'Reference/World_Boundaries_and_Places', dark: true },
  { id: 'streets', title: 'Streets', service: 'World_Street_Map', dark: false },
  { id: 'topo', title: 'Topographic', service: 'World_Topo_Map', dark: false },
  { id: 'light', title: 'Light gray', service: 'Canvas/World_Light_Gray_Base', dark: false },
  { id: 'dark', title: 'Dark gray', service: 'Canvas/World_Dark_Gray_Base', dark: true },
];

export const DEFAULT_BASEMAP: BasemapId = 'satellite';

const tiles = (service: string) =>
  new WebTileLayer({ urlTemplate: `${ESRI}/${service}/MapServer/tile/{level}/{row}/{col}`, copyright: COPYRIGHT });

export function makeBasemap(id: string): Basemap {
  const def = BASEMAPS.find((b) => b.id === id) ?? BASEMAPS[0];
  return new Basemap({
    id: def.id,
    title: def.title,
    // The services' own /info/thumbnail images are blank placeholders; one real tile (Kigali and the north) previews better.
    thumbnailUrl: `${ESRI}/${def.service}/MapServer/tile/9/258/298`,
    baseLayers: [tiles(def.service)],
    ...(def.reference ? { referenceLayers: [tiles(def.reference)] } : {}),
  });
}

export const isDarkBasemap = (id: string | undefined) => BASEMAPS.find((b) => b.id === id)?.dark ?? false;

const STORAGE_KEY = 'yeom-basemap';

/** The basemap last chosen in either map (shared), or satellite. */
export function loadBasemapChoice(): BasemapId {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return BASEMAPS.some((b) => b.id === v) ? (v as BasemapId) : DEFAULT_BASEMAP;
  } catch {
    return DEFAULT_BASEMAP;
  }
}

export function saveBasemapChoice(id: string): void {
  if (!BASEMAPS.some((b) => b.id === id)) return;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
}

/** Rwanda, with a little breathing room. */
export const RWANDA_EXTENT = { xmin: 28.8, ymin: -2.85, xmax: 30.9, ymax: -1.05, spatialReference: { wkid: 4326 } };
