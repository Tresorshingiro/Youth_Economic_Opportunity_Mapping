import { describe, expect, it } from 'vitest';
import { coffeeTreesFor, parseCoffeeTrees } from './coffeeTrees';
import type { Area } from './area';

const rows = parseCoffeeTrees([
  { district: 'Nyamasheke', sector: 'Karambi', prov_engl: 'West', coffee_trees_2015: 1995183 },
  { district: 'Nyamasheke', sector: 'Macuba', prov_engl: 'West', coffee_trees_2015: 1975408 },
  { district: 'Huye', sector: 'Maraba', prov_engl: 'South', coffee_trees_2015: 1402995 },
  { district: 'Huye', sector: 'Bad', prov_engl: 'South', coffee_trees_2015: null },
  { district: '', sector: 'Nowhere', coffee_trees_2015: 5 },
]);
const districts = [
  { id: '36', name: 'Nyamasheke', province: 'Western Province' },
  { id: '24', name: 'Huye', province: 'Southern Province' },
];

describe('coffee trees per sector', () => {
  it('drops rows without a district, sector or count', () => {
    expect(rows).toHaveLength(3);
  });
  it('sums the sectors per district for Rwanda or a province', () => {
    const r = coffeeTreesFor(rows, null, districts);
    expect(r.level).toBe('district');
    expect(r.rows.map((x) => [x.name, x.value])).toEqual([['Nyamasheke', 3970591], ['Huye', 1402995]]);
    expect(r.total).toBe(5373586);
    const west: Area = { code: '3', level: 'province', names: { province: 'Western' }, districtIds: ['36'] };
    expect(coffeeTreesFor(rows, west, districts).rows.map((x) => x.name)).toEqual(['Nyamasheke']);
  });
  it("lists a district's sectors, emphasising a chosen sector", () => {
    const sector: Area = { code: '3601', level: 'sector', names: { district: 'Nyamasheke', sector: 'MACUBA' }, districtIds: ['36'] };
    const r = coffeeTreesFor(rows, sector, districts);
    expect(r.level).toBe('sector');
    expect(r.rows.map((x) => x.name)).toEqual(['Karambi', 'Macuba']);
    expect(r.picked).toBe('Macuba');
    expect(r.place).toBe('Nyamasheke');
  });
});
