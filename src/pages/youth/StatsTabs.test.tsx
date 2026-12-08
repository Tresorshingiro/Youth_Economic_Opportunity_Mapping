import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LabourTab, NeetTab } from './StatsTabs';
import type { Labour, Neet } from '../../data/stats';

vi.mock('../../components/EChart', () => ({ default: (p: { label: string }) => <div role="img" aria-label={p.label} /> }));

const labour: Labour = {
  latest: { period: 'Aug 2023', unemploymentRate: 21, labourForce: 2000, unemployed: 420, population: 3700, participation: 53.7 },
  previous: { period: 'Aug 2022', unemploymentRate: 22.6 },
  rounds: [{ period: 'Aug 2023', employed: 1580, unemployed: 420, outside: 1700 }],
  byArea: [],
};
const neet: Neet = {
  rounds: [{ period: 'Aug 2023', rate: 33.2, count: 1171713, population: 3500000, female: 64.2, male: 35.8 }],
  byEducation: [],
  poverty: { youthBelowLine: 29.6, youthExtreme: 10, overallBelowLine: 38.2, overallExtreme: 12 },
};
const base = { mode: 'light' as const, province: 'all', loading: false, failed: false };

describe('topic tabs follow the province or district chosen', () => {
  it('Labour shows national figures with no place chosen', () => {
    render(<LabourTab {...base} labour={labour} scope={null} scopeStatus={null} />);
    expect(screen.getByText('21.0%')).toBeInTheDocument();
    expect(screen.queryByText('Rwanda only')).toBeNull();
  });

  it("Labour shows the chosen district's estimated status and tags national charts", () => {
    render(<LabourTab {...base} labour={labour} scope="Gasabo" scopeStatus={{ employed: 90, unemployed: 10, outside: 100 }} />);
    expect(screen.getByText(/Youth unemployment · Gasabo/)).toBeInTheDocument();
    expect(screen.getByText('10.0%')).toBeInTheDocument(); // 10 of a labour force of 100
    expect(screen.getByText('50.0%')).toBeInTheDocument(); // participation: 100 of 200 youth
    expect(screen.getByText('Employment status · Gasabo')).toBeInTheDocument();
    expect(screen.getAllByText('Rwanda only').length).toBeGreaterThan(0);
  });

  it("NEET shows the chosen place's rate and NEET youth", () => {
    render(<NeetTab {...base} neet={neet} scope="Kigali" scopeNeet={{ rate: 27.4, districts: 3, female: 60, male: 40 }} />);
    expect(screen.getByText(/Youth NEET rate · Kigali/)).toBeInTheDocument();
    expect(screen.getByText('27.4%')).toBeInTheDocument();
    expect(screen.getByText(/NEET youth · Kigali/)).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(screen.getAllByText('Rwanda only')).toHaveLength(2);
  });

  it('NEET shows the rate per group (LFS 2025) and young women against young men', () => {
    const groups = [
      { category: 'Sex', group: 'Male', rate: 18.34 },
      { category: 'Sex', group: 'Female', rate: 30.49 },
      { category: 'Subsistence agriculture', group: 'Took part', rate: 36.85 },
    ];
    render(<NeetTab {...base} neet={neet} groups={groups} />);
    expect(screen.getByText('NEET rate by sex')).toBeInTheDocument();
    expect(screen.getByText('NEET rate by subsistence farming')).toBeInTheDocument();
    expect(screen.queryByText('Education of NEET youth')).toBeNull();
    expect(screen.getByText(/NEET rate · young women/)).toBeInTheDocument();
    expect(screen.getByText('30.5%')).toBeInTheDocument();
    expect(screen.getByText(/young men 18\.3% · 1\.7× as likely/)).toBeInTheDocument();
  });

  it('NEET says when the per-group table could not be loaded, and keeps the rest', () => {
    render(<NeetTab {...base} neet={neet} groupsFailed />);
    expect(screen.getByText(/NEET rate by group table could not be loaded/)).toBeInTheDocument();
    expect(screen.getByText('Poverty: youth and the whole population')).toBeInTheDocument();
  });
});
