import { StrictMode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Minimal ArcGIS stand-ins: destroying a view rejects the pending loads of its layers,
// exactly what happens when React StrictMode unmounts the first copy of a map in dev.
const fake = vi.hoisted(() => {
  const instances: Layer[] = [];
  class Layer {
    destroyed = false;
    visible = true;
    definitionExpression = '';
    renderer: unknown;
    featureReduction: unknown;
    private settle: { res: () => void; rej: (e: Error) => void } | null = null;
    private loading: Promise<void>;
    constructor(public props: Record<string, unknown> = {}) {
      Object.assign(this, props);
      instances.push(this);
      this.loading = new Promise<void>((res, rej) => (this.settle = { res, rej }));
      this.loading.catch(() => undefined);
      queueMicrotask(() => queueMicrotask(() => !this.destroyed && this.settle?.res()));
    }
    load() {
      return this.loading;
    }
    destroy() {
      this.destroyed = true;
      this.settle?.rej(Object.assign(new Error('Layer destroyed'), { name: 'AbortError' }));
    }
    createQuery() {
      return {};
    }
    queryFeatures() {
      return Promise.resolve({ features: [] });
    }
    queryExtent() {
      return Promise.resolve({ extent: { expand() { return this; } } });
    }
    edits: { addFeatures?: unknown[] }[] = [];
    queryObjectIds() {
      return Promise.resolve([]);
    }
    applyEdits(e: { addFeatures?: unknown[] }) {
      this.edits.push(e);
      return Promise.resolve({});
    }
  }
  class MapStub {
    layers: Layer[];
    basemap: unknown;
    constructor(p: { layers?: Layer[]; basemap?: unknown }) {
      this.layers = p.layers ?? [];
      this.basemap = p.basemap;
    }
    add(l: Layer) {
      this.layers.push(l);
    }
    destroy() {
      this.layers.forEach((l) => l.destroy());
    }
  }
  const views: View[] = [];
  class View {
    map: MapStub;
    constraints: unknown;
    added: { widget: Record<string, unknown>; position: unknown }[] = [];
    ui = { add: (widget: Record<string, unknown>, position: unknown) => this.added.push({ widget, position }), remove() {} };
    constructor(p: { map: MapStub; constraints?: unknown }) {
      this.map = p.map;
      this.constraints = p.constraints;
      views.push(this);
    }
    on() {
      return { remove() {} };
    }
    when() {
      return Promise.resolve();
    }
    goTo() {
      return Promise.resolve();
    }
    whenLayerView(layer: Layer) {
      return layer.load().then(() => ({ highlight: () => ({ remove() {} }) }));
    }
    hitTest() {
      return Promise.resolve({ results: [] });
    }
    destroy() {
      this.map.destroy();
    }
  }
  class Plain {
    constructor(p: Record<string, unknown> = {}) {
      Object.assign(this, p);
    }
  }
  const tagged = (kind: string) => class extends Plain { kind = kind; };
  return { Layer, MapStub, View, Plain, instances, views, tagged };
});

vi.mock('../lib/arcgis', () => ({}));
vi.mock('@arcgis/core/Map', () => ({ default: fake.MapStub }));
vi.mock('@arcgis/core/views/MapView', () => ({ default: fake.View }));
vi.mock('@arcgis/core/layers/FeatureLayer', () => ({ default: fake.Layer }));
vi.mock('@arcgis/core/layers/GeoJSONLayer', () => ({ default: fake.Layer }));
vi.mock('@arcgis/core/layers/WebTileLayer', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/layers/GraphicsLayer', () => ({
  default: class extends fake.Layer {
    graphics: unknown[] = [];
    removeAll() { this.graphics = []; }
    addMany(g: unknown[]) { this.graphics.push(...g); }
  },
}));
vi.mock('@arcgis/core/Graphic', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/geometry/Polygon', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/geometry/Polyline', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/symbols/SimpleLineSymbol', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/Basemap', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/renderers/SimpleRenderer', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/renderers/ClassBreaksRenderer', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/layers/support/FeatureEffect', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/layers/support/FeatureFilter', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/symbols/SimpleMarkerSymbol', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/symbols/SimpleFillSymbol', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/symbols/CIMSymbol', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/PopupTemplate', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/geometry/Extent', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/widgets/Home', () => ({ default: fake.tagged('Home') }));
vi.mock('@arcgis/core/widgets/Expand', () => ({ default: fake.tagged('Expand') }));
vi.mock('@arcgis/core/widgets/Fullscreen', () => ({ default: fake.tagged('Fullscreen') }));
vi.mock('@arcgis/core/widgets/BasemapGallery', () => ({ default: fake.tagged('BasemapGallery') }));
vi.mock('@arcgis/core/widgets/BasemapGallery/support/LocalBasemapsSource', () => ({ default: fake.tagged('LocalBasemapsSource') }));
vi.mock('@arcgis/core/core/reactiveUtils', () => ({ watch: () => ({ remove() {} }) }));
vi.mock('./rwandaMask', () => ({
  createRwandaMask: () => ({ layer: new fake.Layer({ title: 'Outside Rwanda' }), restyle() {} }),
  createAreaMask: () => ({ layer: new fake.Layer({ title: 'Outside the picked area' }), set() {}, restyle() {} }),
}));
vi.mock('@arcgis/core/geometry/Point', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/symbols/TextSymbol', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/symbols/PictureMarkerSymbol', () => ({ default: fake.Plain }));

import YouthMap from './YouthMap';
import EconomyMap from './EconomyMap';
import type { SectorId } from '../config/sectors';

const flush = () => act(async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
});

const ctx = { names: new Map([['12', 'Gasabo']]), pointIds: new Map([['garages', new Map([['12', [3, 7]]])]]) };

describe('maps under React StrictMode (dev double mount)', () => {
  it('YouthMap does not cover a working map with the failure message', async () => {
    render(
      <StrictMode>
        <YouthMap districts={[]} selected={null} province="all" onSelect={() => {}} mode="light" />
      </StrictMode>,
    );
    await flush();
    expect(screen.queryByText(/could not be loaded/i)).toBeNull();
  });

  it('EconomyMap does not report layers as failed', async () => {
    render(
      <StrictMode>
        <EconomyMap filter={{ active: new Set(['finance'] as SectorId[]), hidden: new Set() }} onFilter={() => {}} area={null} onSelect={() => {}} mode="light"
          foodBasket={null} whereCtx={ctx} />
      </StrictMode>,
    );
    await flush();
    expect(screen.queryByText(/could not be drawn/i)).toBeNull();
  });
});

describe('EconomyMap district filter', () => {
  it('gives each layer a filter it can run (FDA by name, garages by object id)', async () => {
    fake.instances.length = 0;
    render(
      <EconomyMap filter={{ active: new Set(['industry', 'transport', 'finance'] as SectorId[]), hidden: new Set() }} onFilter={() => {}} area={{ code: '12', level: 'district', names: { district: 'Gasabo' }, districtIds: ['12'] }} onSelect={() => {}} mode="light"
        foodBasket={null} whereCtx={ctx} />,
    );
    await flush();
    const byTitle = (t: string) => fake.instances.find((l) => l.props.title === t)!;
    expect(byTitle('Bank branches').definitionExpression).toBe("district_id = '12'");
    expect(byTitle('Food & beverage industries (FDA)').definitionExpression).toBe("UPPER(district) = 'GASABO'");
    expect(byTitle('Garages & mechanics').definitionExpression).toBe('objectid IN (3,7)');
    // Only the picked district's outline is drawn, and the map says it is filtered.
    expect(byTitle('Districts').definitionExpression).toBe("district_id = '12'");
    expect(screen.getByRole('status', { name: /Map filtered/ })).toBeInTheDocument();
  });

  it('groups the sites per district across Rwanda, and shows the sites once a district is picked', async () => {
    fake.instances.length = 0;
    const stats = [{ key: 'banks', status: 'ok' as const, byDistrict: new Map([['12', 30]]) }];
    const filter = { active: new Set(['finance'] as SectorId[]), hidden: new Set<string>() };
    const props = { filter, onFilter: () => {}, onSelect: () => {}, mode: 'light' as const, foodBasket: null, whereCtx: ctx, stats };
    const { rerender } = render(<EconomyMap {...props} area={null} />);
    await flush();
    const byTitle = (t: string) => fake.instances.find((l) => l.props.title === t)!;
    expect(byTitle('Sites per district').visible).toBe(true);
    expect(byTitle('Bank branches').visible).toBe(false);
    rerender(<EconomyMap {...props} area={{ code: '12', level: 'district', names: { district: 'Gasabo' }, districtIds: ['12'] }} />);
    await flush();
    expect(byTitle('Sites per district').visible).toBe(false);
    expect(byTitle('Bank branches').visible).toBe(true);
  });
});

describe('EconomyMap density view', () => {
  it('shades the districts and hides the sites, with a legend; without it the sites come back', async () => {
    fake.instances.length = 0;
    const data = new Map([['12', { id: '12', name: 'Gasabo', youth: 300_000, count: 600, value: 20 }], ['11', { id: '11', name: 'Nyarugenge', youth: 100_000, count: 0, value: 0 }]]);
    const filter = { active: new Set(['finance'] as SectorId[]), hidden: new Set<string>() };
    const props = { filter, onFilter: () => {}, area: null, onSelect: () => {}, mode: 'light' as const, foodBasket: null, whereCtx: ctx };
    const { rerender, getByText } = render(<EconomyMap {...props} density={{ data, measure: 'perYouth', onMeasure: () => {} }} />);
    await flush();
    const byTitle = (t: string) => fake.instances.find((l) => l.props.title === t)! as unknown as { visible: boolean; renderer: { classBreakInfos?: unknown[] } };
    expect(byTitle('Bank branches').visible).toBe(false);
    expect(byTitle('Districts').renderer.classBreakInfos?.length).toBeGreaterThan(1);
    expect(getByText('Opportunities per 10,000 youth')).toBeInTheDocument();
    rerender(<EconomyMap {...props} density={null} />);
    await flush();
    expect(byTitle('Bank branches').visible).toBe(true);
    expect(byTitle('Districts').renderer.classBreakInfos).toBeUndefined();
  });
});
describe('map controls', () => {
  const lastView = () => fake.views[fake.views.length - 1];

  function expectControls() {
    const v = lastView();
    const home = v.added.find((a) => a.widget.kind === 'Home');
    expect(home, 'home button').toBeTruthy();
    const full = v.added.find((a) => a.widget.kind === 'Fullscreen');
    expect(full, 'expand button').toBeTruthy();
    expect(full!.position).toBe('top-left');
    // The whole map box goes full screen, so the legend and panels come along.
    expect(full!.widget.element).toBeInstanceOf(HTMLElement);
    const expand = v.added.find((a) => a.widget.kind === 'Expand');
    expect(expand, 'basemap button').toBeTruthy();
    const gallery = expand!.widget.content as Record<string, unknown>;
    expect(gallery.kind).toBe('BasemapGallery');
    const ids = ((gallery.source as { basemaps: { id: string }[] }).basemaps).map((b) => b.id);
    expect(ids).toEqual(['satellite', 'streets', 'topo', 'light', 'dark']);
    expect((v.map.basemap as { id: string }).id).toBe('satellite');
  }

  it('YouthMap has a home button and a basemap gallery, starting on satellite', async () => {
    render(<YouthMap districts={[]} selected={null} province="all" onSelect={() => {}} mode="light" />);
    await flush();
    expectControls();
  });

  it('EconomyMap has a home button and a basemap gallery, starting on satellite', async () => {
    render(
      <EconomyMap filter={{ active: new Set(['finance'] as SectorId[]), hidden: new Set() }} onFilter={() => {}} area={null} onSelect={() => {}} mode="light"
        foodBasket={null} whereCtx={ctx} />,
    );
    await flush();
    expectControls();
  });
});

describe('Rwanda only', () => {
  const lastView = () => fake.views[fake.views.length - 1] as unknown as { map: { layers: { props: Record<string, unknown> }[] }; constraints?: Record<string, unknown> };
  const titles = () => lastView().map.layers.map((l) => l.props.title);

  it('YouthMap shades outside Rwanda above the districts and keeps the view on the country', async () => {
    render(<YouthMap districts={[]} selected={null} province="all" onSelect={() => {}} mode="light" />);
    await flush();
    // District names (fitted to their districts) have a layer of their own, above the shading.
    // Under the Rwanda mask, the shading outside a picked province or district.
    expect(titles()).toEqual(['Youth population by district', 'District labels', 'Outside the picked area', 'Outside Rwanda']);
    expect(lastView().constraints).toMatchObject({ geometry: expect.anything(), rotationEnabled: false });
  });

  it('EconomyMap shades outside Rwanda between the district outlines and the points', async () => {
    render(
      <EconomyMap filter={{ active: new Set(['finance'] as SectorId[]), hidden: new Set() }} onFilter={() => {}} area={null} onSelect={() => {}} mode="light"
        foodBasket={null} whereCtx={ctx} />,
    );
    await flush();
    const t = titles();
    expect(t.slice(0, 4)).toEqual(['Districts', 'Outside the picked area', 'Outside Rwanda', 'Picked area']);
    expect(t.indexOf('Bank branches')).toBeGreaterThan(3);
    // The district circles sit above every site, and the district names above them.
    expect(t.slice(-2)).toEqual(['Sites per district', 'District names']);
    expect(lastView().constraints).toMatchObject({ geometry: expect.anything(), rotationEnabled: false });
  });
});

describe('YouthMap province filter', () => {
  const d = (id: string, province: string) => ({ id, name: id, province, total: 1, age: { a16_20: 0, a21_25: 0, a26_30: 0 }, male: 0, female: 0,
    sexByAge: { male: [0, 0, 0] as [number, number, number], female: [0, 0, 0] as [number, number, number] }, youthPct: 0 });
  const districts = [d('11', 'City of Kigali'), d('12', 'City of Kigali'), d('51', 'Eastern Province')];

  it('shows only the chosen province on the map, by district id (names in the source data are misspelt)', async () => {
    fake.instances.length = 0;
    const { rerender } = render(<YouthMap districts={districts} selected={null} province="City of Kigali" onSelect={() => {}} mode="light" />);
    await flush();
    const layer = fake.instances.find((l) => l.props.title === 'Youth population by district')!;
    expect(layer.definitionExpression).toBe("district_id IN ('11','12')");
    rerender(<YouthMap districts={districts} selected={null} province="Eastern Province" onSelect={() => {}} mode="light" />);
    await flush();
    expect(layer.definitionExpression).toBe("district_id IN ('51')");
    rerender(<YouthMap districts={districts} selected={null} province="all" onSelect={() => {}} mode="light" />);
    await flush();
    expect(layer.definitionExpression).toBe('1=1');
  });

  it('draws only the picked district, labels included, and says the map is filtered', async () => {
    fake.instances.length = 0;
    const onClear = vi.fn();
    const { rerender } = render(<YouthMap districts={districts} selected={null} province="all" onSelect={() => {}} mode="light" onClearArea={onClear} />);
    await flush();
    const byTitle = (t: string) => fake.instances.find((l) => l.props.title === t)!;
    expect(byTitle('Youth population by district').definitionExpression).toBe('1=1');
    expect(screen.queryByRole('status', { name: /Map filtered/ })).toBeNull();
    rerender(<YouthMap districts={districts} selected="12" province="all" onSelect={() => {}} mode="light" onClearArea={onClear} />);
    await flush();
    expect(byTitle('Youth population by district').definitionExpression).toBe("district_id = '12'");
    expect(screen.getByRole('status', { name: 'Map filtered to 12 district' })).toBeInTheDocument();
    screen.getByRole('button', { name: 'Clear the filter' }).click();
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
