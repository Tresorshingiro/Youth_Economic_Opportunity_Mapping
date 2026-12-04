import type MapView from '@arcgis/core/views/MapView';
import ExportMenu from '../components/ExportMenu';
import { composeImage, loadImage, type LegendRow } from '../lib/exportImage';

/**
 * The map as an image (PNG, copy, or print): what the map shows now, at twice its size on screen, with a title,
 * the legend below it and the export date. Sits in the top-right corner, left of the basemap button.
 */
export default function MapExport({ view, title, subtitle, legend }: {
  view: () => MapView | null;
  title: string;
  subtitle?: string;
  legend?: { title?: string; items: LegendRow[]; note?: string };
}) {
  const make = async () => {
    const v = view();
    if (!v || !v.ready) throw new Error('The map is still loading');
    const shot = await v.takeScreenshot({ format: 'png', width: Math.round(v.width * 2), height: Math.round(v.height * 2) });
    const img = await loadImage(shot.dataUrl);
    return composeImage({ title, subtitle, image: img, width: v.width, height: v.height, legend });
  };
  return (
    <div className="absolute right-[55px] top-[15px] z-20">
      <ExportMenu title={title} make={make} print variant="map" />
    </div>
  );
}
