import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EconomyFilterPanel from './EconomyFilterPanel';
import { defaultFilter, type SectorFilter } from '../data/sectorFilter';

function setup(filter: SectorFilter = defaultFilter()) {
  const onChange = vi.fn();
  render(
    <EconomyFilterPanel filter={filter} onChange={onChange} sectorCounts={{ trade: 1200, finance: 98 }}
      layerCounts={new Map([['trade-centres', 900]])} shown={1298} total={7799} scopeLabel="Rwanda" failed={[]} mode="light"
      clustered onClustered={() => {}} showDistricts onShowDistricts={() => {}} />,
  );
  return onChange;
}

describe('EconomyFilterPanel', () => {
  it('lists every sector with its count, ticked when shown', () => {
    setup();
    const trade = screen.getByRole('checkbox', { name: /Trade & Commerce/ });
    expect(trade).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: /^Mining/ })).toHaveAttribute('aria-checked', 'true');
    // Industry is partly on: Bralirwa selling points start hidden inside it.
    expect(screen.getByRole('checkbox', { name: /Industry & Manufacturing/ })).toHaveAttribute('aria-checked', 'mixed');
    expect(screen.getByText('1.2k')).toBeInTheDocument();
    expect(screen.getByTitle('1,298 of 7,799 records shown')).toBeInTheDocument();
  });

  it('filters the map to one sector with "Only"', async () => {
    const onChange = setup();
    await userEvent.click(screen.getByTitle('Show only Trade & Commerce'));
    const f = onChange.mock.calls[0][0] as SectorFilter;
    expect([...f.active]).toEqual(['trade']);
  });

  it('opens a sector to switch its layers one by one', async () => {
    const onChange = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Trade & Commerce layers' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Petrol stations/ }));
    const f = onChange.mock.calls[0][0] as SectorFilter;
    expect(f.hidden.has('petrol-stations')).toBe(true);
  });

  it('offers Reset only once the filter differs from the default', () => {
    setup();
    expect(screen.queryByText('Reset')).toBeNull();
  });
});
