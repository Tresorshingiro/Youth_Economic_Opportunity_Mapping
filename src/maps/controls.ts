import type MapView from '@arcgis/core/views/MapView';
import Home from '@arcgis/core/widgets/Home';
import Expand from '@arcgis/core/widgets/Expand';
import Fullscreen from '@arcgis/core/widgets/Fullscreen';
import BasemapGallery from '@arcgis/core/widgets/BasemapGallery';
import LocalBasemapsSource from '@arcgis/core/widgets/BasemapGallery/support/LocalBasemapsSource';
import Extent from '@arcgis/core/geometry/Extent';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils';
import { BASEMAPS, RWANDA_EXTENT, makeBasemap } from './basemap';

/**
 * Home button (back to all of Rwanda) under the zoom buttons, and a basemap
 * gallery behind a button in the top-right corner. Every map opens on imagery;
 * `onBasemap` hears about a change. With `expandElement`, a button under Home shows that element full screen
 * (the map's whole box, so its legend, panels and hover cards come along). Returns a function that stops watching.
 */
export function addMapControls(view: MapView, onBasemap?: (id: string) => void, expandElement?: HTMLElement | null): () => void {
  view.ui.add(new Home({ view, viewpoint: { targetGeometry: new Extent(RWANDA_EXTENT) } as __esri.ViewpointProperties }), 'top-left');
  view.ui.add(new Fullscreen({ view, ...(expandElement ? { element: expandElement } : {}) }), 'top-left');

  const gallery = new BasemapGallery({
    view,
    source: new LocalBasemapsSource({ basemaps: BASEMAPS.map((b) => makeBasemap(b.id)) }),
  });
  view.ui.add(
    new Expand({ view, content: gallery, expandIcon: 'basemap', expandTooltip: 'Change basemap', group: 'top-right', mode: 'floating' }),
    'top-right',
  );

  const watcher = reactiveUtils.watch(
    () => view.map?.basemap?.id,
    (id) => {
      if (id) onBasemap?.(id);
    },
  );
  return () => watcher.remove();
}
