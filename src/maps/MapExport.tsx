import type MapView from '@arcgis/core/views/MapView';
import ExportMenu from '../components/ExportMenu';
import { composeImage, loadImage, type LegendRow } from '../lib/exportImage';

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Waits until the view has drawn a change (the labels enlarged for the picture). A change takes a moment to
 * register as "updating", so this waits for it to start (up to 0.4 s), then to finish (up to 5 s), then for two
 * more frames to be painted.
 */
async function settled(view: MapView) {
  await frame();
  await frame();
  for (let t = 0; t < 400 && !view.updating; t += 50) await sleep(50);
  for (let t = 0; t < 5000 && view.updating; t += 50) await sleep(50);
  await frame();
  await frame();
}

/**
 * The map as an image (PNG, copy, or print): what the map shows now, at twice its size on screen, with a title,
 * the legend below it and the export date. Sits in the top-right corner, left of the basemap button.
 * `prepare` readies the map for the picture (larger district labels) and returns what puts it back.
 */
export default function MapExport({ view, title, subtitle, legend, prepare }: {
  view: () => MapView | null;
  title: string;
  subtitle?: string;
  legend?: { title?: string; items: LegendRow[]; note?: string };
  prepare?: () => () => void;
}) {
  const make = async () => {
    const v = view();
    if (!v || !v.ready) throw new Error('The map is still loading');
    const scale = 2;
    const width = Math.round(v.width * scale);
    const height = Math.round(v.height * scale);
    const restore = prepare?.();
    let shot: { dataUrl: string };
    try {
      if (restore) await settled(v);
      shot = await v.takeScreenshot({ format: 'png', width, height });
    } finally {
      restore?.();
    }
    const picture = await loadImage(shot.dataUrl);
    return composeImage({ title, subtitle, image: picture, width: v.width, height: v.height, legend });
  };
  return (
    <div className="absolute right-[55px] top-[15px] z-20">
      <ExportMenu title={title} make={make} print variant="map" />
    </div>
  );
}
