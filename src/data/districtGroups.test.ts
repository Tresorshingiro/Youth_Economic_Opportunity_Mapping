import { describe, expect, it } from 'vitest';
import { bubbleLayout, bubbleSize, bubbleSvg, districtGroups, groupSlices, groupsOn } from './districtGroups';
import type { LayerStats } from './economy';

const stats: LayerStats[] = [
  { key: 'banks', status: 'ok', byDistrict: new Map([['11', 40], ['12', 10]]) },
  { key: 'saccos', status: 'ok', byDistrict: new Map([['12', 15], ['51', 0]]) },
  { key: 'mining-sites', status: 'failed', byDistrict: new Map([['11', 99]]) },
];
const names = new Map([['11', 'Nyarugenge'], ['12', 'Gasabo'], ['51', 'Rwamagana']]);

describe('districtGroups', () => {
  it('counts the sites of the layers on show per district, most first, leaving out empty districts', () => {
    const g = districtGroups(stats, () => true, null, names);
    expect(g.map((x) => [x.name, x.total])).toEqual([['Nyarugenge', 40], ['Gasabo', 25]]);
    expect(g[1].layers.map((l) => [l.key, l.count])).toEqual([['saccos', 15], ['banks', 10]]);
  });

  it('counts only layers on show, and only the districts asked for (a province)', () => {
    const g = districtGroups(stats, (k) => k === 'saccos', ['12', '51'], names);
    expect(g.map((x) => [x.id, x.total])).toEqual([['12', 15]]);
  });

  it('never counts a layer that failed to load', () => {
    expect(districtGroups(stats, (k) => k === 'mining-sites', null, names)).toEqual([]);
  });
});

describe('groupsOn', () => {
  const base = { area: null, density: false, fieldFilter: false, hasStats: true };
  it('groups across Rwanda and within a province', () => {
    expect(groupsOn(base)).toBe(true);
    expect(groupsOn({ ...base, area: { code: '1', level: 'province', names: {}, districtIds: [] } })).toBe(true);
  });
  it('shows the sites themselves once a district or smaller area is picked', () => {
    expect(groupsOn({ ...base, area: { code: '12', level: 'district', names: {}, districtIds: ['12'] } })).toBe(false);
    expect(groupsOn({ ...base, area: { code: '1201', level: 'sector', names: {}, districtIds: ['12'] } })).toBe(false);
  });
  it('does not group under the district shading or a mineral filter, or before the counts load', () => {
    expect(groupsOn({ ...base, density: true })).toBe(false);
    expect(groupsOn({ ...base, fieldFilter: true })).toBe(false);
    expect(groupsOn({ ...base, hasStats: false })).toBe(false);
  });
});

describe('bubbleLayout (a district\'s circles, one per sub-category)', () => {
  it('puts one circle in the middle and two side by side', () => {
    expect(bubbleLayout([30])).toEqual({ offsets: [[0, 0]], reach: 15 });
    const two = bubbleLayout([30, 20]);
    expect(two.offsets[0][0]).toBeLessThan(0);
    expect(two.offsets[1][0]).toBeGreaterThan(0);
    expect(two.offsets.every(([, dy]) => dy === 0)).toBe(true);
  });

  it('rings more circles around the middle without any two overlapping', () => {
    const sizes = [40, 34, 26, 20];
    const { offsets, reach } = bubbleLayout(sizes);
    for (let i = 0; i < sizes.length; i++) {
      for (let j = i + 1; j < sizes.length; j++) {
        const d = Math.hypot(offsets[i][0] - offsets[j][0], offsets[i][1] - offsets[j][1]);
        expect(d).toBeGreaterThanOrEqual((sizes[i] + sizes[j]) / 2);
      }
    }
    // The largest (most sites) sits at the top; the name goes below the lowest circle.
    expect(offsets[0][1]).toBeGreaterThan(0);
    expect(reach).toBeGreaterThan(0);
  });

  it('sizes a circle by its sites, 20 to 42 px', () => {
    expect(bubbleSize(0, 100)).toBe(20);
    expect(bubbleSize(100, 100)).toBe(42);
  });

  it('draws a circle in its colour with its number', () => {
    const svg = bubbleSvg('#db2777', '58', 30);
    expect(svg).toContain('fill="#db2777"');
    expect(svg).toContain('>58</text>');
  });
});

describe('groupSlices (a district\'s sites per sub-category)', () => {
  const group = { id: '12', name: 'Gasabo', total: 30, layers: [{ key: 'markets', title: 'Markets', count: 10 }, { key: 'trade-centres', title: 'Trade centres', count: 20 }] };

  it('gives each sub-category its own slice on a category tab, most first', () => {
    const slices = groupSlices(group, (k) => ({ key: k, label: k, color: k === 'markets' ? '#db2777' : '#2563eb' }));
    expect(slices.map((s) => [s.key, s.count, s.color])).toEqual([['trade-centres', 20, '#2563eb'], ['markets', 10, '#db2777']]);
  });

  it('merges layers of one category into one slice on the overview', () => {
    const slices = groupSlices(group, () => ({ key: 'trade', label: 'Trade & Commerce', color: '#2563eb' }));
    expect(slices).toEqual([{ key: 'trade', label: 'Trade & Commerce', color: '#2563eb', count: 30 }]);
  });
});
