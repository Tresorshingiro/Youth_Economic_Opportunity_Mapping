/**
 * Production server: the access middleware first, then the built SPA from dist/
 * with an index.html fallback for client-side routes.
 */
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSessionSecret, createAccessMiddleware } from './access.mjs';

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

function serveStatic(distDir, req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  } catch {
    res.statusCode = 400;
    return res.end('Bad request');
  }
  const root = resolve(distDir);
  let file = normalize(join(root, pathname));
  if (file !== root && !file.startsWith(root + sep)) {
    res.statusCode = 400;
    return res.end('Bad request');
  }
  const isFile = existsSync(file) && statSync(file).isFile();
  if (!isFile) file = join(root, 'index.html');
  res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  // Hashed assets are immutable; the HTML shell must always be revalidated.
  res.setHeader('Cache-Control', isFile && pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  const stream = createReadStream(file);
  stream.on('error', () => {
    if (!res.headersSent) res.statusCode = 500;
    res.end();
  });
  stream.pipe(res);
}

/** The request handler, exported for tests. Never lets an error escape as an unhandled rejection. */
export function createHandler({ distDir, access }) {
  return async function handler(req, res) {
    try {
      await access(req, res, () => serveStatic(distDir, req, res));
    } catch {
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    }
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  if (existsSync(join(root, '.env')) && typeof process.loadEnvFile === 'function') process.loadEnvFile(join(root, '.env'));
  // This entry point is the production server: behave as production unless told otherwise.
  process.env.NODE_ENV ??= 'production';
  assertSessionSecret();

  const PORT = Number(process.env.PORT || 4180);
  const handler = createHandler({
    distDir: join(root, 'dist'),
    access: createAccessMiddleware({ dataDir: join(root, 'server', 'data') }),
  });
  http.createServer(handler).listen(PORT, () => console.log(`Youth Economic Opportunity Mapping on http://localhost:${PORT}`));
}
