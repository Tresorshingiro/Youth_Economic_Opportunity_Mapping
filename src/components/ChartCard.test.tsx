import { useContext, useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ECharts } from 'echarts/core';
import { ChartCard } from './Cards';
import { ChartExportContext } from './chartExport';

/** Stands in for EChart: registers a chart with the card around it, as EChart does. */
function FakeChart() {
  const register = useContext(ChartExportContext);
  useEffect(() => {
    register?.({} as ECharts);
    return () => register?.(null);
  }, [register]);
  return <div role="img" aria-label="chart" />;
}

describe('ChartCard export', () => {
  it('offers a card with a chart as an image', async () => {
    render(<ChartCard title="Youth per district" subtitle="All 30 districts"><FakeChart /></ChartCard>);
    const button = await screen.findByRole('button', { name: 'Export Youth per district' });
    await userEvent.click(button);
    expect(screen.getByRole('menuitem', { name: /Download PNG/ })).toBeInTheDocument();
  });

  it('shows no export button on a card without a chart, or while loading', () => {
    const { rerender } = render(<ChartCard title="Health services"><p>Figures</p></ChartCard>);
    expect(screen.queryByRole('button', { name: /Export/ })).toBeNull();
    rerender(<ChartCard title="Youth per district" loading><FakeChart /></ChartCard>);
    expect(screen.queryByRole('button', { name: /Export/ })).toBeNull();
  });
});
