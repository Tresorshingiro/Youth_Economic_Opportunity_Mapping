import { describe, expect, it } from 'vitest';
import { defaultFilter, isDefault, layerShown, onlySector, sectorState, selectSector, toggleLayer, toggleSector } from './sectorFilter';

describe('sector filter', () => {
  it('starts with every category on, Bralirwa selling points hidden inside Trade', () => {
    const f = defaultFilter();
    expect(sectorState(f, 'trade')).toBe('partly');
    expect(sectorState(f, 'mining')).toBe('on');
    expect(sectorState(f, 'industry')).toBe('on');
    expect(layerShown(f, 'bralirwa')).toBe(false);
    expect(layerShown(f, 'fda-industries')).toBe(true);
    expect(isDefault(f)).toBe(true);
  });

  it('shows Bralirwa selling points in one click', () => {
    const f = toggleLayer(defaultFilter(), 'bralirwa');
    expect(layerShown(f, 'bralirwa')).toBe(true);
    expect(sectorState(f, 'industry')).toBe('on');
    expect(isDefault(f)).toBe(false);
  });

  it('switches a sector off and back on with all its layers', () => {
    let f = toggleLayer(defaultFilter(), 'petrol-stations');
    expect(sectorState(f, 'trade')).toBe('partly');
    f = toggleSector(f, 'trade');
    expect(sectorState(f, 'trade')).toBe('off');
    f = toggleSector(f, 'trade');
    expect(sectorState(f, 'trade')).toBe('on');
    expect(layerShown(f, 'petrol-stations')).toBe(true);
  });

  it('shows one layer alone when it is picked inside a sector that is off', () => {
    const g = toggleLayer(toggleSector(defaultFilter(), 'tourism'), 'hotels');
    expect(layerShown(g, 'hotels')).toBe(true);
    expect(layerShown(g, 'bars')).toBe(false);
    expect(sectorState(g, 'tourism')).toBe('partly');
  });

  it('switches the sector off when its last layer is switched off', () => {
    const f = toggleLayer(toggleLayer(defaultFilter(), 'banks'), 'saccos');
    expect(sectorState(f, 'finance')).toBe('off');
    expect(f.hidden.has('banks')).toBe(false);
    expect(f.hidden.has('saccos')).toBe(false);
  });

  it('selects one category alone, and the same click again goes back to all', () => {
    const f = selectSector(defaultFilter(), 'mining');
    expect([...f.active]).toEqual(['mining']);
    expect(layerShown(f, 'trade-centres')).toBe(false);
    const g = selectSector(f, 'health');
    expect([...g.active]).toEqual(['health']);
    expect(isDefault(selectSector(g, 'health'))).toBe(true);
  });

  it('keeps Bralirwa hidden when Trade is selected alone', () => {
    const f = selectSector(defaultFilter(), 'trade');
    expect(layerShown(f, 'markets')).toBe(true);
    expect(layerShown(f, 'bralirwa')).toBe(false);
  });

  it('shows only one sector', () => {
    const f = onlySector('trade');
    expect([...f.active]).toEqual(['trade']);
    expect(layerShown(f, 'trade-centres')).toBe(true);
    expect(layerShown(f, 'banks')).toBe(false);
    expect(isDefault(f)).toBe(false);
  });
});
