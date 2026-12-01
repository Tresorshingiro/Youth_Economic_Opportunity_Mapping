import type MapView from '@arcgis/core/views/MapView';
import Home from '@arcgis/core/widgets/Home';
import Expand from '@arcgis/core/widgets/Expand';
import BasemapGallery from '@arcgis/core/widgets/BasemapGallery';
import LocalBasemapsSource from '@arcgis/core/widgets/BasemapGallery/support/LocalBasemapsSource';
import Extent from '@arcgis/core/geometry/Extent';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils';
import { BASEMAPS, RWANDA_EXTENT, makeBasemap, saveBasemapChoice } from './basemap';

/**
 * Home button (back to all of Rwanda) under the zoom buttons, and a basemap
 * gallery behind a button in the top-right corner. The chosen basemap is
 * remembered for both maps. Returns a function that stops watching.
 */
export function addMapControls(view: MapView, onBasemap?: (id: string) => void): () => void {
  view.ui.add(new Home({ view, viewpoint: { targetGeometry: new Extent(RWANDA_EXTENT) } as __esri.ViewpointProperties }), 'top-left');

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
      if (!id) return;
      saveBasemapChoice(id);
      onBasemap?.(id);
    },
  );
  return () => watcher.remove();
}
