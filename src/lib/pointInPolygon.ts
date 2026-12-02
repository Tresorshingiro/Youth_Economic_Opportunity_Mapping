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

/** The district a WGS84 point falls in, or null when it is outside all of them. */
export function districtOfPoint(lon: number, lat: number, districts: DistrictShape[]): string | null {
  return districts.find((d) => inside(lon, lat, d.rings))?.id ?? null;
}
