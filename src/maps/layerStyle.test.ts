import { describe, expect, it } from 'vitest';
import { LAYERS } from '../config/sectors';
import { SECTOR_COLORS } from '../theme';
import { layerStyle } from './layerStyle';

const def = (key: string) => LAYERS.find((l) => l.key === key)!;
const agri = LAYERS.filter((l) => l.sector === 'agriculture');

describe('layerStyle', () => {
  it('colours by category on the overview: the category colour, round, flagships as stars', () => {
    expect(layerStyle(def('coffee-washing'), 'light', false)).toEqual({ color: SECTOR_COLORS.agriculture.light, shape: 'circle' });
    expect(layerStyle(def('flagships'), 'light', false).shape).toBe('star');
  });

  it('gives each layer of a category tab its own colour and shape, the first keeping the category colour', () => {
    const styles = agri.map((l) => layerStyle(l, 'light', true));
    expect(styles[0]).toEqual({ color: SECTOR_COLORS.agriculture.light, shape: 'circle' });
    expect(new Set(styles.map((s) => s.color)).size).toBe(agri.length);
    expect(new Set(styles.map((s) => `${s.color}${s.shape}`)).size).toBe(agri.length);
    // No further layer takes a hue close to the category's own green.
    expect(styles.slice(1).map((s) => s.color)).not.toContain('#16a34a');
  });

  it('tells apart every layer of the largest category (Tourism, 7 layers) by colour and shape together', () => {
    const tourism = LAYERS.filter((l) => l.sector === 'tourism').map((l) => layerStyle(l, 'light', true));
    expect(new Set(tourism.map((s) => `${s.color}${s.shape}`)).size).toBe(tourism.length);
  });
});
