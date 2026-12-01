import { describe, expect, it } from 'vitest';
import { districtOfPoint } from './pointInPolygon';

// Two unit squares side by side; district 02 has a hole in the middle.
const districts = [
  { id: '01', rings: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] },
  { id: '02', rings: [[[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]], [[1.4, 0.4], [1.6, 0.4], [1.6, 0.6], [1.4, 0.6], [1.4, 0.4]]] },
];

describe('districtOfPoint', () => {
  it('finds the district a point falls in', () => {
    expect(districtOfPoint(0.5, 0.5, districts)).toBe('01');
    expect(districtOfPoint(1.2, 0.8, districts)).toBe('02');
  });
  it('treats holes as outside', () => expect(districtOfPoint(1.5, 0.5, districts)).toBeNull());
  it('returns null outside every district', () => expect(districtOfPoint(5, 5, districts)).toBeNull());
});
