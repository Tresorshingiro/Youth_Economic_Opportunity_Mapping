import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EconomyFilterPanel from './EconomyFilterPanel';
import { defaultFilter, type SectorFilter } from '../data/sectorFilter';

async function setup(filter: SectorFilter = defaultFilter()) {
  const onChange = vi.fn();
  render(
    <EconomyFilterPanel filter={filter} onChange={onChange} sectorCounts={{ trade: 1200, finance: 98 }}
      layerCounts={new Map([['trade-centres', 900]])} shown={1298} total={7799} scopeLabel="Rwanda" failed={[]} mode="light"
      clustered onClustered={() => {}} showDistricts onShowDistricts={() => {}} />,
  );
  // The panel starts folded: open it, as a user would.
  await userEvent.click(screen.getByRole('button', { name: /^Opportunities/ }));
  return onChange;
}

describe('EconomyFilterPanel', () => {
  it('starts folded, so the map shows in full', () => {
    render(
      <EconomyFilterPanel filter={defaultFilter()} onChange={() => {}} sectorCounts={{}} layerCounts={new Map()} shown={0} total={0}
        scopeLabel="Rwanda" failed={[]} mode="light" clustered onClustered={() => {}} showDistricts onShowDistricts={() => {}} />,
    );
    expect(screen.getByRole('button', { name: /^Opportunities/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Categories on the map' })).toBeNull();
  });

  it('lists every sector with its count, ticked when shown', async () => {
    await setup();
    const trade = screen.getByRole('checkbox', { name: /Trade & Commerce/ });
    expect(trade).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: /^Mining/ })).toHaveAttribute('aria-checked', 'true');
    // Industry is partly on: Bralirwa selling points start hidden inside it.
    expect(screen.getByRole('checkbox', { name: /Industry & Manufacturing/ })).toHaveAttribute('aria-checked', 'mixed');
    expect(screen.getByText('1.2k')).toBeInTheDocument();
    expect(screen.getByTitle('1,298 of 7,799 records shown')).toBeInTheDocument();
  });

  it('filters the map to one sector with "Only"', async () => {
    const onChange = await setup();
    await userEvent.click(screen.getByTitle('Show only Trade & Commerce'));
    const f = onChange.mock.calls[0][0] as SectorFilter;
    expect([...f.active]).toEqual(['trade']);
  });

  it('opens a sector to switch its layers one by one', async () => {
    const onChange = await setup();
    await userEvent.click(screen.getByRole('button', { name: 'Trade & Commerce layers' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Petrol stations/ }));
    const f = onChange.mock.calls[0][0] as SectorFilter;
    expect(f.hidden.has('petrol-stations')).toBe(true);
  });

  it('offers Reset only once the filter differs from the default', async () => {
    await setup();
    expect(screen.queryByText('Reset')).toBeNull();
  });
});
