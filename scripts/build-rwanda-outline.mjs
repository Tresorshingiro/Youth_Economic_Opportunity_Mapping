#!/usr/bin/env node
/**
 * Regenerate Rwanda's outline for the map mask (shading outside the country).
 *
 *   npm run data:rwanda-outline
 *
 * Unions the 30 district shapes in server/data/district-boundaries.json and writes
 * src/maps/rwanda-outline.json. Done here, once, so the browser never downloads
 * the ArcGIS geometry engine (~660 KB gzipped) just to build one outline.
 */
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Polygon from '@arcgis/core/geometry/Polygon.js';
import * as unionOperator from '@arcgis/core/geometry/operators/unionOperator.js';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const districts = JSON.parse(readFileSync(join(root, 'server', 'data', 'district-boundaries.json'), 'utf8'));

const signedArea = (ring) => ring.reduce((s, [x1, y1], i) => {
  const [x2, y2] = ring[(i + 1) % ring.length];
  return s + (x1 * y2 - x2 * y1);
}, 0);

const country = unionOperator.executeMany(districts.map((d) => new Polygon({ rings: d.rings, spatialReference: { wkid: 4326 } })));
// Outer rings are clockwise (negative). The union also returns hundreds of sliver holes
// where neighbouring simplified districts do not quite meet; Rwanda has no enclaves, so all holes go.
const rings = country.rings
  .filter((r) => signedArea(r) < 0)
  .map((r) => r.map(([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5]));

const out = join(root, 'src', 'maps', 'rwanda-outline.json');
writeFileSync(out, JSON.stringify({ source: 'server/data/district-boundaries.json', rings }));
const kb = (statSync(out).size / 1024).toFixed(0);
console.log(`${districts.length} districts → ${rings.length} rings (${country.rings.length - rings.length} sliver holes dropped) · ${kb} KB → ${out}`);
