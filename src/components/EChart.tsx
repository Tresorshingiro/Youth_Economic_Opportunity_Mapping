import { useContext, useEffect, useRef } from 'react';
import { ChartExportContext } from './chartExport';
import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart, PieChart, ScatterChart, TreemapChart } from 'echarts/charts';
import { DatasetComponent, GridComponent, LegendComponent, MarkLineComponent, TitleComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import type { EChartsCoreOption } from 'echarts/core';

echarts.use([BarChart, PieChart, ScatterChart, HeatmapChart, TreemapChart, VisualMapComponent, MarkLineComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent, DatasetComponent, SVGRenderer]);

interface Props {
  option: EChartsCoreOption;
  height: number;
  label: string;
  /** Called with the clicked category / slice name. */
  onClick?: (name: string, dataIndex: number) => void;
}

/** Thin ECharts wrapper: SVG renderer, resizes with its container, reports clicks by name. */
export default function EChart({ option, height, label, onClick }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  // The card around this chart (if any) gets it, to offer it as an image.
  const register = useContext(ChartExportContext);
  const registerRef = useRef(register);
  registerRef.current = register;

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, undefined, { renderer: 'svg' });
    chartRef.current = chart;
    registerRef.current?.(chart);
    chart.on('click', (p) => clickRef.current?.(String(p.name), p.dataIndex));
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      registerRef.current?.(null);
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return <div ref={ref} style={{ height }} role="img" aria-label={label} />;
}
