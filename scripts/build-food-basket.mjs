#!/usr/bin/env node
/**
 * Regenerate the food basket snapshot.
 *
 *   node scripts/build-food-basket.mjs "<path to FoodBasketSitesJoined.csv>"
 *
 * Writes server/data/food-basket.geojson (served only to signed-in users) and
 * prints a report. Personal fields in the CSV are never written out.
 */
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { buildCollection } from './food-basket-lib.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const csvPath = process.argv[2];
if (!csvPath) {
  console.error('Usage: node scripts/build-food-basket.mjs <csvPath>');
  process.exit(1);
}

// The export is usually UTF-8, but some versions arrive as Windows-1252.
const bytes = readFileSync(csvPath);
let text = bytes.toString('utf8');
if (text.includes('�')) text = bytes.toString('latin1');

const rows = parse(text, { columns: true, skip_empty_lines: true, bom: true, relax_column_count: true });
const codes = JSON.parse(readFileSync(join(root, 'scripts', 'food-basket-codes.json'), 'utf8'));
const districts = JSON.parse(readFileSync(join(root, 'server', 'data', 'districts.json'), 'utf8'));
const known = new Set(districts.map((d) => String(d.id)));

const boundaries = JSON.parse(readFileSync(join(root, 'server', 'data', 'district-boundaries.json'), 'utf8'));

const { collection, report } = buildCollection(rows, codes, known, boundaries);
collection.generatedFrom = latestEdit(rows) ?? statSync(csvPath).mtime.toISOString().slice(0, 10);

/** The snapshot's date is the newest edit inside the data, not the file's download date. */
function latestEdit(all) {
  let max = 0;
  for (const r of all) {
    for (const v of [r.last_edited_date, r.created_date, r.editdate]) {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v ?? ''));
      if (m) max = Math.max(max, Date.UTC(+m[3], +m[1] - 1, +m[2]));
    }
  }
  return max ? new Date(max).toISOString().slice(0, 10) : null;
}

const out = join(root, 'server', 'data', 'food-basket.geojson');
writeFileSync(out, JSON.stringify(collection));

const mb = (statSync(out).size / 1024 / 1024).toFixed(2);
console.log(`rows ${rows.length} · kept ${report.kept} · dropped ${report.dropped} · ${mb} MB → ${out}`);
console.log(`snapshot date ${collection.generatedFrom}`);
if (report.unknownDistricts.length) console.log(`districts not matched to the youth layer: ${report.unknownDistricts.join(', ')}`);
