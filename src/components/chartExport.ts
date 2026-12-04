import { createContext } from 'react';
import type { ECharts } from 'echarts/core';
import { composeImage, loadImage } from '../lib/exportImage';

/** A ChartCard hands this to the chart inside it, which registers itself so the card can export it. */
export const ChartExportContext = createContext<((chart: ECharts | null) => void) | null>(null);

/** The chart as drawn now (SVG renderer), with the card's title and subtitle, as a canvas. */
export async function chartCanvas(chart: ECharts, title: string, subtitle?: string): Promise<HTMLCanvasElement> {
  // The SVG the chart has drawn on the page (renderToSVGString is only for server-side rendering).
  const el = chart.getDom().querySelector('svg');
  if (!el) throw new Error('The chart is not drawn yet');
  const clone = el.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute('style');
  const svg = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await loadImage(url);
    return composeImage({ title, subtitle, image: img, width: chart.getWidth(), height: chart.getHeight() });
  } finally {
    URL.revokeObjectURL(url);
  }
}
