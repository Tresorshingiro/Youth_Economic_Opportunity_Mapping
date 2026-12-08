import { describe, expect, it, vi } from 'vitest';
import { fireEvent, cleanup, render, screen, within } from '@testing-library/react';
import CategoryView, { type CategoryViewProps } from './CategoryView';
import { ThemeProvider } from '../theme';
import type { LayerStats } from '../data/economy';
import type { Area } from '../data/area';

vi.mock('../maps/EconomyMap', () => ({ default: (p: { density?: unknown; filter: { hidden: Set<string> }; fieldFilter?: { values: string[] } | null }) => (
  <div data-testid="map" data-hidden={[...p.filter.hidden].sort().join(',')} data-values={p.fieldFilter?.values.join(',') ?? ''}>{p.density ? 'districts view' : 'sites view'}</div>
) }));
/** A chart's click, as a button: it clicks the item named in `clickName`. */
let clickName = '';
vi.mock('../components/EChart', () => ({ default: (p: { label: string; onClick?: (name: string, i: number) => void }) => (
  <div role="img" aria-label={p.label}>{p.onClick && <button type="button" aria-label={`Click ${p.label}`} onClick={() => p.onClick!(clickName, 0)} />}</div>
) }));
vi.mock('../data/jobSeekers', async (original) => ({
  ...(await original<typeof import('../data/jobSeekers')>()),
  fetchJobSeekers: () => Promise.resolve(new Map([
    ['11', { all: 1000, youth: 400, youthFemale: 250, sector: { mining: { all: 30, youth: 12 }, trade: { all: 300, youth: 150 }, industry: { all: 0, youth: 0 }, agriculture: { all: 0, youth: 0 } } }],
    ['12', { all: 2000, youth: 600, youthFemale: 300, sector: { mining: { all: 70, youth: 28 }, trade: { all: 500, youth: 250 }, industry: { all: 0, youth: 0 }, agriculture: { all: 0, youth: 0 } } }],
  ])),
}));
vi.mock('../hooks/useCategoryDetail', () => ({ useCategoryDetail: () => ({ groups: [{ title: 'Mine sites by mineral', layer: 'mining-sites', field: 'commodity', rows: [{ value: 'Coltan', count: 3 }] }], loading: false }) }));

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
    expect(screen.getAllByText('60').length).toBeGreaterThan(0);
    expect(screen.getByText(/^1(\.0)? per 10,000 youth/)).toBeInTheDocument();
    // Gisagara has no mine site recorded: one of four districts with none.
    expect(screen.getByText('1 of 4')).toBeInTheDocument();
    expect(screen.getAllByText('Nyarugenge').length).toBeGreaterThan(0);
    // The sites map opens first; the distribution is the second view.
    expect(screen.getByTestId('map')).toHaveTextContent('sites view');
    fireEvent.click(screen.getByRole('radio', { name: 'Distribution' }));
    expect(screen.getByTestId('map')).toHaveTextContent('districts view');
    expect(screen.getByText('Coltan: 3')).toBeInTheDocument();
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
    expect(screen.getAllByText('4').length).toBeGreaterThan(0);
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

  it('opens with a pie of the sub-categories, counted in the area', () => {
    setup({ cat: 'health', stats: [
      { key: 'health-centres', status: 'ok', byDistrict: new Map([['11', 8], ['12', 4]]) },
      { key: 'hospitals', status: 'ok', byDistrict: new Map([['12', 2]]) },
    ] });
    const pie = screen.getByRole('img', { name: /health.* sites mapped by sub-category, rwanda/i });
    // The first card in the chart column.
    expect(pie.closest('section')!.querySelector('h3')).toHaveTextContent(/by sub-category/);
    expect(screen.getByText(/share of the 14 sites mapped/i)).toBeInTheDocument();
  });

  it('shows a sub-category alone on the map when its slice is clicked, and all again on a second click', () => {
    setup({ cat: 'health', stats: [
      { key: 'health-centres', status: 'ok', byDistrict: new Map([['11', 8]]) },
      { key: 'hospitals', status: 'ok', byDistrict: new Map([['12', 2]]) },
    ] });
    const map = screen.getByTestId('map');
    expect(map.dataset.hidden).toBe('');
    clickName = 'District hospitals';
    fireEvent.click(screen.getByRole('button', { name: /click health.* by sub-category/i }));
    expect(map.dataset.hidden).toBe('clinics,health-centres,health-posts');
    fireEvent.click(screen.getByRole('button', { name: /click health.* by sub-category/i }));
    expect(map.dataset.hidden).toBe('');
  });

  it('narrows the map to a mineral picked in the Mining pie', () => {
    setup();
    clickName = 'Coltan';
    fireEvent.click(screen.getByRole('button', { name: /click mining.* by sub-category/i }));
    expect(screen.getByTestId('map').dataset.values).toBe('Coltan');
  });
  it('shows a one-layer category broken down by its own field, without repeating the chart', () => {
    setup();
    expect(screen.getAllByText('Mine sites by mineral')).toHaveLength(1);
    expect(screen.getByRole('img', { name: /mining sites mapped by sub-category/i })).toBeInTheDocument();
  });
  it('Mining: a card with sites and youth job seekers, sites beside the rate per district, and job seekers in the table', async () => {
    setup();
    expect(screen.getByText('Mining at a glance')).toBeInTheDocument();
    // 12 + 28 youth job seekers seek work in mining, of 1,000 youth job seekers.
    expect(await screen.findByText('40')).toBeInTheDocument();
    expect(screen.getByText(/^4(\.0)?% of youth job seekers · 100 of all ages/)).toBeInTheDocument();
    expect(screen.getByText('Youth job seekers in mining (MIFOTRA)')).toBeInTheDocument();
    expect(screen.getByText(/job seekers from MIFOTRA/)).toBeInTheDocument();
    // No chart of sites per 10,000 youth per district any more.
    expect(screen.queryByRole('img', { name: /per 10,000 youth by district/i })).toBeNull();
    expect(screen.getByRole('img', { name: 'Mining sites per district' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /youth job seekers in mining and quarrying vs mining sites, per district/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /youth job seekers \(mining, mifotra\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download csv/i })).toBeInTheDocument();
    expect(screen.queryByText('What is mapped')).toBeNull();
  });

  it('Trade: sites beside the rate, stacked by type, and a column per type in the table', () => {
    setup({ cat: 'trade', stats: [
      { key: 'trade-centres', status: 'ok', byDistrict: new Map([['11', 5]]) },
      { key: 'markets', status: 'ok', byDistrict: new Map([['11', 2], ['12', 3]]) },
    ] });
    expect(screen.queryByRole('img', { name: /per 10,000 youth/i })).toBeNull();
    expect(screen.getByText('Trade & Commerce at a glance')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Trade & Commerce sites per district' })).toBeInTheDocument();
    expect(screen.getByText('Youth job seekers in trade (MIFOTRA)')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /sites per district, stacked by type/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^markets/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^all sites/i })).toBeInTheDocument();
    expect(screen.queryByText('What is mapped')).toBeNull();
  });

  it('Trade: youth job seekers seeking trade work per district, with their total, and columns in the table', async () => {
    setup({ cat: 'trade', stats: [{ key: 'markets', status: 'ok', byDistrict: new Map([['11', 2], ['12', 3]]) }] });
    expect(await screen.findByRole('img', { name: /youth job seekers in trade \(commerce\) vs trade & commerce sites, per district/i })).toBeInTheDocument();
    // 150 + 250 youth name trade, of 1,000 youth job seekers; 800 of all ages.
    expect(screen.getByText(/Job seekers from MIFOTRA · 400 youth · 40(\.0)?% of youth job seekers · 800 of all ages/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /youth job seekers \(trade, mifotra\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /all-age job seekers \(trade, mifotra\)/i })).toBeInTheDocument();
  });

  it('Finance has no job seekers sector, so no job seekers chart', () => {
    setup({ cat: 'finance', stats: [{ key: 'banks', status: 'ok', byDistrict: new Map([['11', 12]]) }] });
    expect(screen.queryByRole('img', { name: /job seekers/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /job seekers/i })).toBeNull();
  });

  it('Industry: figure tiles that filter the map, industries per district, and no layer list', async () => {
    setup({ cat: 'industry', stats: [
      { key: 'industrial-parks', status: 'ok', byDistrict: new Map([['12', 1]]) },
      { key: 'fda-industries', status: 'ok', byDistrict: new Map([['11', 7], ['12', 3]]) },
    ] });
    expect(screen.getByText('Industry & Manufacturing at a glance')).toBeInTheDocument();
    expect(await screen.findByText('Youth job seekers in manufacturing (MIFOTRA)')).toBeInTheDocument();
    expect(screen.queryByText('What is mapped')).toBeNull();
    expect(screen.queryByText('Industrial parks & special economic zones')).toBeNull();
    expect(screen.getByRole('img', { name: 'Food and beverage industries per district' })).toBeInTheDocument();
    const tile = screen.getByRole('button', { name: /food & beverage industries \(fda\)\s*10/i });
    fireEvent.click(tile);
    expect(screen.getByTestId('map').dataset.hidden).toBe('industrial-parks');
    expect(tile).toHaveAttribute('aria-pressed', 'true');
  });
  it('Finance: banks and SACCOs, by type, saying the MIFOTRA register has no matching sector, and no per-10,000 chart', () => {
    setup({ cat: 'finance', stats: [
      { key: 'banks', status: 'ok', byDistrict: new Map([['11', 12], ['12', 30]]) },
      { key: 'saccos', status: 'ok', byDistrict: new Map([['11', 9], ['12', 15]]) },
    ] });
    expect(screen.getByText('Financial Services at a glance')).toBeInTheDocument();
    // 42 bank branches and 24 SACCOs.
    expect(screen.getAllByText('66').length).toBeGreaterThan(0);
    expect(screen.getByText('No matching sector in the MIFOTRA register')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Banks & SACCOs per district' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /financial services sites mapped by sub-category/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /sites per district, stacked by type/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^umurenge saccos/i })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /per 10,000 youth/i })).toBeNull();
    expect(screen.queryByText('What is mapped')).toBeNull();
  });

  it('Tourism: a pie, sites beside the rate, sites stacked by type, and a column per type', () => {
    setup({ cat: 'tourism', stats: [
      { key: 'hotels', status: 'ok', byDistrict: new Map([['11', 5]]) },
      { key: 'museums', status: 'ok', byDistrict: new Map([['12', 2]]) },
    ] });
    expect(screen.getByRole('img', { name: /tourism & hospitality sites mapped by sub-category/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /sites per district, stacked by type/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^museums/i })).toBeInTheDocument();
    expect(screen.queryByText('What is mapped')).toBeNull();
  });
  it('gives the remaining tabs the same format: pie or figure card, sites beside the rate, stacked types, no layer list', () => {
    setup({ cat: 'health', stats: [
      { key: 'health-centres', status: 'ok', byDistrict: new Map([['11', 8]]) },
      { key: 'hospitals', status: 'ok', byDistrict: new Map([['12', 2]]) },
    ] });
    expect(screen.getByText('Health at a glance')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /per 10,000 youth/i })).toBeNull();
    expect(screen.getByRole('img', { name: /health sites per district, stacked by type/i })).toBeInTheDocument();
    expect(screen.queryByText('What is mapped')).toBeNull();
    cleanup();
    setup({ cat: 'transport', stats: [{ key: 'garages', status: 'ok', byDistrict: new Map([['11', 3]]) }] });
    expect(screen.getByText('Transport & Services at a glance')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /stacked by type/i })).toBeNull();
    expect(screen.queryByText('What is mapped')).toBeNull();
  });
  it('says so when nothing of the category is mapped', () => {
    setup({ stats: [{ key: 'mining-sites', status: 'ok', byDistrict: new Map() }] });
    expect(screen.getByText(/nothing mapped for mining/i)).toBeInTheDocument();
    expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
  });
});
