import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import CategoryView, { type CategoryViewProps } from './CategoryView';
import { ThemeProvider } from '../theme';
import type { LayerStats } from '../data/economy';
import type { Area } from '../data/area';

vi.mock('../maps/EconomyMap', () => ({ default: (p: { density?: unknown }) => <div data-testid="map">{p.density ? 'districts view' : 'sites view'}</div> }));
vi.mock('../components/EChart', () => ({ default: (p: { label: string }) => <div role="img" aria-label={p.label} /> }));
vi.mock('../hooks/useCategoryDetail', () => ({ useCategoryDetail: () => ({ groups: [{ title: 'Mine sites by mineral', rows: [{ value: 'Coltan', count: 3 }] }], loading: false }) }));

const districts = [
  { id: '11', name: 'Nyarugenge', province: 'Kigali City', total: 100_000 },
  { id: '12', name: 'Gasabo', province: 'Kigali City', total: 300_000 },
  { id: '21', name: 'Nyanza', province: 'Southern', total: 100_000 },
  { id: '22', name: 'Gisagara', province: 'Southern', total: 100_000 },
] as CategoryViewProps['districts'];

const stats: LayerStats[] = [{ key: 'mining-sites', status: 'ok', byDistrict: new Map([['11', 20], ['12', 30], ['21', 10]]) }];

function setup(over: Partial<CategoryViewProps> = {}) {
  const props: CategoryViewProps = {
    cat: 'mining', stats, districts, area: null, areaData: { rings: null, counts: null, spatialIds: new Map(), loading: false },
    whereCtx: { names: new Map(), pointIds: new Map() }, foodBasket: null, flagships: null, industries: [], loading: false,
    onPickArea: vi.fn(), ...over,
  };
  render(<ThemeProvider><CategoryView {...props} /></ThemeProvider>);
  return props;
}

describe('CategoryView', () => {
  it('shows the sites, the rate per 10,000 youth and the best and least served districts across Rwanda', () => {
    setup();
    expect(screen.getByText('60')).toBeInTheDocument();
    expect(screen.getByText(/^1(\.0)? per 10,000 youth/)).toBeInTheDocument();
    // Gisagara has no mine site recorded: one of four districts with none.
    expect(screen.getByText('1 of 4')).toBeInTheDocument();
    expect(screen.getAllByText('Nyarugenge').length).toBeGreaterThan(0);
    // The sites map opens first; the distribution is the second view.
    expect(screen.getByTestId('map')).toHaveTextContent('sites view');
    fireEvent.click(screen.getByRole('radio', { name: 'Distribution' }));
    expect(screen.getByTestId('map')).toHaveTextContent('districts view');
    expect(screen.getByText('Coltan')).toBeInTheDocument();
    expect(screen.getByText(/low figures can mean the layer has not been collected there yet/i)).toBeInTheDocument();
  });

  it('gives a picked district its rank among its province, with no comparison to a national rate', () => {
    const area: Area = { code: '22', level: 'district', names: { province: 'Southern', district: 'Gisagara' }, districtIds: ['22'] };
    setup({ area });
    // Ranked within its province: Nyanza first, Gisagara second.
    const card = screen.getByText(/rank per 10,000 youth/i).closest('div')!;
    expect(within(card).getByText('2 of 2')).toBeInTheDocument();
    expect(screen.queryByText(/rwanda's rate|compared with rwanda|vs rwanda|×/i)).toBeNull();
    expect(screen.getByTestId('map')).toHaveTextContent('sites view');
  });

  it('shows counts but no rate below district level, where youth is not known', () => {
    const area: Area = { code: '1101', level: 'sector', names: { province: 'Kigali City', district: 'Nyarugenge', sector: 'Gitega' }, districtIds: ['11'] };
    setup({ area, areaData: { rings: null, counts: new Map([['mining-sites', 4]]), spatialIds: new Map(), loading: false } });
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText(/youth is known per district only/i)).toBeInTheDocument();
  });

  it('shows food basket hectares by crop and per district on the Agriculture tab', () => {
    const site = (district_id: string, area_ha: number) => ({
      type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [30, -2] },
      properties: { district_id, area_ha, crops_a: ['Maize'], surveyed: true },
    });
    setup({ cat: 'agriculture', stats: [], foodBasket: { type: 'FeatureCollection', features: [site('11', 12), site('21', 3)] } });
    expect(screen.getByText('Food basket crops by area')).toBeInTheDocument();
    expect(screen.getByText(/15 ha in all/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /food basket hectares by crop and season/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Food basket hectares per district' })).toBeInTheDocument();
    // Districts with no area have no box in the treemap, so they are named under it.
    expect(screen.getByText('No area recorded: Gasabo, Gisagara.')).toBeInTheDocument();
  });

  it('says so when nothing of the category is mapped', () => {
    setup({ stats: [{ key: 'mining-sites', status: 'ok', byDistrict: new Map() }] });
    expect(screen.getByText(/nothing mapped for mining/i)).toBeInTheDocument();
    expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
  });
});
