/**
 * Production server: the access middleware first, then the built SPA from dist/
 * with an index.html fallback for client-side routes.
 */
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAccessMiddleware } from './access.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
if (existsSync(join(root, '.env')) && typeof process.loadEnvFile === 'function') process.loadEnvFile(join(root, '.env'));

const DIST = join(root, 'dist');
const PORT = Number(process.env.PORT || 4180);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res) {
  const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  let file = normalize(join(DIST, pathname));
  if (!file.startsWith(DIST)) {
    res.statusCode = 400;
    return res.end('Bad request');
  }
  const isFile = existsSync(file) && statSync(file).isFile();
  if (!isFile) file = join(DIST, 'index.html');
  const type = TYPES[extname(file)] || 'application/octet-stream';
  res.setHeader('Content-Type', type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  // Hashed assets are immutable; the HTML shell must always be revalidated.
  res.setHeader('Cache-Control', isFile && pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  createReadStream(file).pipe(res);
}

const access = createAccessMiddleware({ dataDir: join(root, 'server', 'data') });

http
  .createServer((req, res) => access(req, res, () => serveStatic(req, res)))
  .listen(PORT, () => console.log(`Youth Economic Opportunity Mapping on http://localhost:${PORT}`));
