import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DistrictTable from './DistrictTable';
import type { DistrictRate } from '../data/gaps';

const rows: DistrictRate[] = [
  { id: '11', name: 'Nyarugenge', province: 'Kigali City', youth: 100_000, count: 20, rate: 2 },
  { id: '12', name: 'Gasabo', province: 'Kigali City', youth: 300_000, count: 30, rate: 1 },
  { id: '22', name: 'Gisagara', province: 'Southern', youth: 100_000, count: 4, rate: 0.4 },
];

const names = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[1].textContent);

describe('DistrictTable', () => {
  it('lists districts most per 10,000 youth first, with no national comparison', () => {
    render(<DistrictTable rows={rows} selected={null} onPick={vi.fn()} />);
    expect(names()).toEqual(['Nyarugenge', 'Gasabo', 'Gisagara']);
    expect(screen.queryByText(/rwanda/i)).toBeNull();
    expect(screen.queryByText(/×/)).toBeNull();
  });

  it('sorts by a column header, and flips on a second click', async () => {
    render(<DistrictTable rows={rows} selected={null} onPick={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /^sites/i }));
    expect(names()).toEqual(['Gasabo', 'Nyarugenge', 'Gisagara']);
    await userEvent.click(screen.getByRole('button', { name: /^sites/i }));
    expect(names()).toEqual(['Gisagara', 'Nyarugenge', 'Gasabo']);
  });

  it('picks a district on click and highlights the picked one', async () => {
    const onPick = vi.fn();
    render(<DistrictTable rows={rows} selected="12" onPick={onPick} />);
    expect(screen.getByRole('row', { name: /gasabo/i })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('row', { name: /gisagara/i }));
    expect(onPick).toHaveBeenCalledWith('22');
  });
});
