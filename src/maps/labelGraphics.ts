import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Polyline from '@arcgis/core/geometry/Polyline';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import TextSymbol from '@arcgis/core/symbols/TextSymbol';
import { planLabels } from './fitInDistrict';

const WGS84 = { wkid: 4326 };

/**
 * District labels as map graphics: bold white text with a dark halo, on its district; a district too small for
 * a readable label (Nyarugenge) gets it beside the district with a pointer line and a dot on the district, as
 * the exported pictures used to draw it. Every graphic carries its district_id.
 */
export function districtLabelGraphics(
  items: { id: string; rings: number[][][]; lines: string[] }[],
  metersPerPx: number,
  font = { max: 11, min: 5.5 },
): Graphic[] {
  const out: Graphic[] = [];
  const texts: Graphic[] = [];
  for (const l of planLabels(items, metersPerPx, font)) {
    const attributes = { district_id: l.id };
    if (l.pointer) {
      const path = [[l.pointer.from, l.pointer.to]];
      // A white line under a dark one, so the pointer shows on any colour; then the dot on the district.
      out.push(
        new Graphic({ geometry: new Polyline({ paths: path, spatialReference: WGS84 }), attributes, symbol: new SimpleLineSymbol({ color: [255, 255, 255, 0.95], width: 2.6 }) }),
        new Graphic({ geometry: new Polyline({ paths: path, spatialReference: WGS84 }), attributes, symbol: new SimpleLineSymbol({ color: [15, 23, 42, 0.95], width: 1.1 }) }),
        new Graphic({
          geometry: new Point({ longitude: l.pointer.from[0], latitude: l.pointer.from[1] }), attributes,
          symbol: new SimpleMarkerSymbol({ style: 'circle', size: 6, color: [15, 23, 42, 1], outline: { color: [255, 255, 255, 1], width: 1.3 } }),
        }),
      );
    }
    texts.push(new Graphic({
      geometry: new Point({ longitude: l.at[0], latitude: l.at[1] }),
      attributes,
      symbol: new TextSymbol({
        text: l.lines.join('\n'),
        color: '#ffffff', haloColor: [0, 0, 0, 0.75], haloSize: l.size < 7 ? 0.9 : l.size > 14 ? 1.8 : 1.25,
        verticalAlignment: 'middle', horizontalAlignment: 'center', lineHeight: 1,
        font: { family: 'Noto Sans', size: `${l.size}px`, weight: 'bold' },
      }),
    }));
  }
  // Text last, so no pointer line crosses a label.
  return [...out, ...texts];
}
