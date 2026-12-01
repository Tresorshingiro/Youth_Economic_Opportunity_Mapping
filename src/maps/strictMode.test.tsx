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
    added: { widget: Record<string, unknown>; position: unknown }[] = [];
    ui = { add: (widget: Record<string, unknown>, position: unknown) => this.added.push({ widget, position }) };
    constructor(p: { map: MapStub }) {
      this.map = p.map;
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
vi.mock('@arcgis/core/Basemap', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/renderers/SimpleRenderer', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/renderers/ClassBreaksRenderer', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/symbols/SimpleMarkerSymbol', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/symbols/SimpleFillSymbol', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/PopupTemplate', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/geometry/Extent', () => ({ default: fake.Plain }));
vi.mock('@arcgis/core/widgets/Home', () => ({ default: fake.tagged('Home') }));
vi.mock('@arcgis/core/widgets/Expand', () => ({ default: fake.tagged('Expand') }));
vi.mock('@arcgis/core/widgets/BasemapGallery', () => ({ default: fake.tagged('BasemapGallery') }));
vi.mock('@arcgis/core/widgets/BasemapGallery/support/LocalBasemapsSource', () => ({ default: fake.tagged('LocalBasemapsSource') }));
vi.mock('@arcgis/core/core/reactiveUtils', () => ({ watch: () => ({ remove() {} }) }));

import YouthMap from './YouthMap';
import EconomyMap from './EconomyMap';

const flush = () => act(async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
});

const ctx = { names: new Map([['12', 'Gasabo']]), pointIds: new Map([['garages', new Map([['12', [3, 7]]])]]) };

describe('maps under React StrictMode (dev double mount)', () => {
  it('YouthMap does not cover a working map with the failure message', async () => {
    render(
      <StrictMode>
        <YouthMap districts={[]} metric="total" selected={null} province="all" onSelect={() => {}} mode="light" />
      </StrictMode>,
    );
    await flush();
    expect(screen.queryByText(/could not be loaded/i)).toBeNull();
  });

  it('EconomyMap does not report layers as failed', async () => {
    render(
      <StrictMode>
        <EconomyMap active={new Set(['finance'])} hiddenLayers={new Set()} selected={null} onSelect={() => {}} mode="light"
          view="points" foodBasket={null} densityCounts={new Map()} whereCtx={ctx} />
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
      <EconomyMap active={new Set(['industry', 'transport', 'finance'])} hiddenLayers={new Set()} selected="12" onSelect={() => {}} mode="light"
        view="points" foodBasket={null} densityCounts={new Map()} whereCtx={ctx} />,
    );
    await flush();
    const byTitle = (t: string) => fake.instances.find((l) => l.props.title === t)!;
    expect(byTitle('Bank branches').definitionExpression).toBe("district_id = '12'");
    expect(byTitle('Food & beverage industries (FDA)').definitionExpression).toBe("UPPER(district) = 'GASABO'");
    expect(byTitle('Garages & mechanics').definitionExpression).toBe('objectid IN (3,7)');
  });
});
describe('map controls', () => {
  const lastView = () => fake.views[fake.views.length - 1];

  function expectControls() {
    const v = lastView();
    const home = v.added.find((a) => a.widget.kind === 'Home');
    expect(home, 'home button').toBeTruthy();
    const expand = v.added.find((a) => a.widget.kind === 'Expand');
    expect(expand, 'basemap button').toBeTruthy();
    const gallery = expand!.widget.content as Record<string, unknown>;
    expect(gallery.kind).toBe('BasemapGallery');
    const ids = ((gallery.source as { basemaps: { id: string }[] }).basemaps).map((b) => b.id);
    expect(ids).toEqual(['satellite', 'streets', 'topo', 'light', 'dark']);
    expect((v.map.basemap as { id: string }).id).toBe('satellite');
  }

  it('YouthMap has a home button and a basemap gallery, starting on satellite', async () => {
    render(<YouthMap districts={[]} metric="total" selected={null} province="all" onSelect={() => {}} mode="light" />);
    await flush();
    expectControls();
  });

  it('EconomyMap has a home button and a basemap gallery, starting on satellite', async () => {
    render(
      <EconomyMap active={new Set(['finance'])} hiddenLayers={new Set()} selected={null} onSelect={() => {}} mode="light"
        view="points" foodBasket={null} densityCounts={new Map()} whereCtx={ctx} />,
    );
    await flush();
    expectControls();
  });
});

describe('YouthMap province filter', () => {
  const d = (id: string, province: string) => ({ id, name: id, province, total: 1, age: { a16_20: 0, a21_25: 0, a26_30: 0 }, male: 0, female: 0,
    sexByAge: { male: [0, 0, 0] as [number, number, number], female: [0, 0, 0] as [number, number, number] }, youthPct: 0 });
  const districts = [d('11', 'City of Kigali'), d('12', 'City of Kigali'), d('51', 'Eastern Province')];

  it('shows only the chosen province on the map, by district id (names in GeoHub are misspelt)', async () => {
    fake.instances.length = 0;
    const { rerender } = render(<YouthMap districts={districts} metric="total" selected={null} province="City of Kigali" onSelect={() => {}} mode="light" />);
    await flush();
    const layer = fake.instances.find((l) => l.props.title === 'Youth population by district')!;
    expect(layer.definitionExpression).toBe("district_id IN ('11','12')");
    rerender(<YouthMap districts={districts} metric="total" selected={null} province="Eastern Province" onSelect={() => {}} mode="light" />);
    await flush();
    expect(layer.definitionExpression).toBe("district_id IN ('51')");
    rerender(<YouthMap districts={districts} metric="total" selected={null} province="all" onSelect={() => {}} mode="light" />);
    await flush();
    expect(layer.definitionExpression).toBe('1=1');
  });
});