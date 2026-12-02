import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

vi.mock('./EChart', () => ({ default: () => <div data-testid="chart" /> }));
vi.mock('../hooks/useYouthStats', () => ({
  useYouthStats: () => ({
    loading: false,
    failed: [],
    population: null,
    labour: { latest: { period: 'Aug 2023', unemploymentRate: 21, labourForce: 2072570, participation: 53.7 }, rounds: [] },
    neet: null,
    economy: null,
    education: {
      national: { literacy: 87.7, literacyBefore: 84.6, technical: 5.1, year: '2025', yearBefore: '2018' },
      byProvince: [{ province: 'Kigali', literacy: 94.1, literacyBefore: 91.4, technical: 6.5, technicalBefore: 4 }],
      rates: [],
    },
    ict: { national: { computerLiteracy: 18.2, computerLiteracyBefore: 13.1, internetUse: 28.1 }, byProvince: [{ province: 'Kigali', now: 36.1, before: 26.9 }], internet: [] },
  }),
}));

import NationalIndicators from './NationalIndicators';

const tile = (label: string) => screen.getByText(label).parentElement!;

describe('NationalIndicators with a province chosen', () => {
  it('shows the province figure where the table has one, with the national figure for comparison', () => {
    render(<NationalIndicators province="City of Kigali" mode="light" />);
    expect(within(tile('Literacy · Kigali')).getByText('94.1%')).toBeInTheDocument();
    expect(within(tile('Literacy · Kigali')).getByText(/National 87\.7%/)).toBeInTheDocument();
    expect(within(tile('Computer literacy · Kigali')).getByText('36.1%')).toBeInTheDocument();
  });

  it('marks figures that have no provincial breakdown as national', () => {
    render(<NationalIndicators province="City of Kigali" mode="light" />);
    expect(within(tile('Youth unemployment · Rwanda')).getByText('21.0%')).toBeInTheDocument();
    expect(screen.getAllByText('National only').length).toBeGreaterThanOrEqual(5);
  });

  it('no longer shows the school progression chart', () => {
    render(<NationalIndicators province="all" mode="light" />);
    expect(screen.queryByText('School progression')).toBeNull();
  });

  it('shows no badges without a province', () => {
    render(<NationalIndicators province="all" mode="light" />);
    expect(screen.queryByText('National only')).toBeNull();
    expect(within(tile('Literacy')).getByText('87.7%')).toBeInTheDocument();
  });
});