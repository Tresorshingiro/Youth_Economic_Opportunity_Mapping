import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FlagshipList from './FlagshipList';
import type { Flagship } from '../data/flagships';

const site = (o: Partial<Flagship>): Flagship => ({
  siteId: 'X', project: 'P', projectName: null, siteName: null, siteType: 'Hub', activity: null, capacity: null, areaHa: null,
  implementer: null, youthJobs: null, status: null, notes: null, district: null, sector: null, districtId: null, sectorId: null, ...o,
});

const PIGS = ['Rusizi', 'Huye', 'Musanze'].map((d, i) => site({
  siteId: `MYPIG-0${i + 1}`, project: 'MYPIG', projectName: 'Empowering Youth through commercial PIG farming',
  siteType: 'Pig farming hub', activity: 'Pigs (meat and breeding)', status: 'Planned', district: d, districtId: `4${i}`,
}));
const SEEDS = [
  site({ siteId: 'SEED-01', project: 'SEED-HUB', siteType: 'Seed production hub', activity: 'Potato seed' }),
  site({ siteId: 'SEED-02', project: 'SEED-HUB', siteType: 'Seed production hub', activity: 'Rice seed' }),
];

describe('FlagshipList', () => {
  it('shows one row per project, says what its sites share once, and lists each site as a place', () => {
    const pick = vi.fn();
    render(<FlagshipList sites={PIGS} unlocated={SEEDS} onPickDistrict={pick} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByText(/Pigs \(meat and breeding\)/)).toHaveLength(1);
    expect(screen.getAllByText('Planned')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Huye/ }));
    expect(pick).toHaveBeenCalledWith('41');
    // The seed hubs differ by crop: the crop goes on each chip.
    expect(screen.getByText('· Potato seed')).toBeInTheDocument();
    expect(screen.getAllByText('To be located')).toHaveLength(2);
    expect(screen.getByText(/2 projects · 3 sites on the map · 2 to be located/)).toBeInTheDocument();
  });

  it('never lists a site twice', () => {
    render(<FlagshipList sites={[...PIGS, ...SEEDS]} unlocated={SEEDS} onPickDistrict={() => undefined} />);
    expect(screen.getAllByText('To be located')).toHaveLength(2);
  });
});
