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
  class View {
    map: MapStub;
    constructor(p: { map: MapStub }) {
      this.map = p.map;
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
  return { Layer, MapStub, View, Plain, instances };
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
        <YouthMap districts={[]} metric="total" selected={null} onSelect={() => {}} mode="light" />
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