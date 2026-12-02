import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MapLegend, { rampItems } from './MapLegend';

describe('MapLegend', () => {
  it('gives one range per colour class, from the lowest value to the highest', () => {
    const items = rampItems(['a', 'b', 'c'], [0, 10, 20, 30], String);
    expect(items.map((i) => i.label)).toEqual(['0 – 10', '10 – 20', '20 – 30']);
    expect(items.map((i) => i.color)).toEqual(['a', 'b', 'c']);
  });

  it('is a button that drops the legend down and folds it back', async () => {
    render(<MapLegend title="Youth per district" items={[{ color: '#000', label: '1k – 2k' }]} note="Zoom in" />);
    const button = screen.getByRole('button', { name: 'Legend' });
    expect(screen.queryByText('1k – 2k')).not.toBeInTheDocument();
    await userEvent.click(button);
    expect(screen.getByRole('region', { name: 'Youth per district' })).toBeInTheDocument();
    expect(screen.getByText('1k – 2k')).toBeInTheDocument();
    expect(screen.getByText('Zoom in')).toBeInTheDocument();
    await userEvent.click(button);
    expect(screen.queryByText('1k – 2k')).not.toBeInTheDocument();
  });
});
