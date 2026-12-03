export interface DistrictShape {
  id: string;
  name?: string;
  /** Esri JSON rings in WGS84: outer rings and holes, tested with the even-odd rule. */
  rings: number[][][];
}

/** Whether a point lies inside the rings (even-odd: holes excluded, separate villages each count once). */
export function insideRings(x: number, y: number, rings: number[][][]): boolean {
  return inside(x, y, rings);
}

function inside(x: number, y: number, rings: number[][][]): boolean {
  let hit = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}

/**
 * The outer edge of a set of village outlines: an edge shared by two neighbouring villages appears twice
 * and is dropped, so what is left is the area's boundary (and any hole in it).
 */
export function outerEdges(rings: number[][][]): number[][][] {
  const key = (p: number[]) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
  const seen = new Map<string, { path: number[][]; n: number }>();
  for (const ring of rings) {
    for (let i = 0; i + 1 < ring.length; i++) {
      const a = key(ring[i]);
      const b = key(ring[i + 1]);
      if (a === b) continue;
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      const e = seen.get(k);
      if (e) e.n += 1;
      else seen.set(k, { path: [ring[i], ring[i + 1]], n: 1 });
    }
  }
  return [...seen.values()].filter((e) => e.n === 1).map((e) => e.path);
}

/** The district a WGS84 point falls in, or null when it is outside all of them. */
export function districtOfPoint(lon: number, lat: number, districts: DistrictShape[]): string | null {
  return districts.find((d) => inside(lon, lat, d.rings))?.id ?? null;
}
