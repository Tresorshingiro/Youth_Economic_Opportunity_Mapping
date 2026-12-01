/**
 * Backend-for-frontend for Youth Economic Opportunity Mapping.
 *
 * The GeoHub feature services are private. The browser never holds a GeoHub
 * token: the user signs in here, this server exchanges the credentials for a
 * token, keeps it in an encrypted HttpOnly cookie, and proxies an allowlist of
 * feature-service paths with the token attached. Everything the browser calls
 * is same-origin.
 *
 * Adapted from Agriculture-and-Livestock/server/access-server.js, minus the
 * portal framing machinery (no HTML rewriting, no header stripping for frames).
 */
import crypto from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const COOKIE = 'yeom_session';
const SERVER_PROXY_BASE = '/api/portal/srv';

/**
 * Read-only allowlist below SERVER_URL: server info, service and layer
 * metadata, and queries. Edit operations (applyEdits, deleteFeatures, …) and
 * everything else are a 403.
 */
const SERVICE = '\\/rest\\/services\\/Hosted\\/(?:youth_district|Youth_Opportunities|population_characteristics|labor_force|economic_activity|education|neet|internet_ict)\\/FeatureServer';
const META = new RegExp(`^(?:\\/rest\\/info|${SERVICE}(?:\\/layers|\\/\\d+)?)\\/?$`);
const QUERY = new RegExp(`^${SERVICE}(?:\\/\\d+)?\\/query\\/?$`);

/** Output formats that never render an HTML Services Directory page (which embeds the token in links). */
const FORMATS = new Set(['json', 'pjson', 'pbf', 'geojson']);

const UPSTREAM_TIMEOUT_MS = 30_000;
const MAX_BODY = 64 * 1024;

// Response headers that must not be forwarded: framing/transport policy of the
// upstream, cookies, redirects (their URL can carry the token), and
// length/encoding headers that no longer describe the body.
const SKIP_HEADERS = new Set([
  'location',
  'set-cookie',
  'strict-transport-security',
  'content-security-policy',
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
]);

const isProd = () => process.env.NODE_ENV === 'production';

function portalUrl() {
  return (process.env.PORTAL_URL || 'https://gh.space.gov.rw/portal').replace(/\/$/, '');
}

function serverUrl() {
  return (process.env.SERVER_URL || portalUrl().replace(/\/portal$/, '/server')).replace(/\/$/, '');
}

const PLACEHOLDER_SECRET = 'change-this-in-production';

/** Production entry points call this before listening: no real secret, no server. */
export function assertSessionSecret(env = process.env) {
  const s = env.SESSION_SECRET;
  if (!s || s === PLACEHOLDER_SECRET || s.length < 24) {
    throw new Error('SESSION_SECRET must be set to a random value of at least 24 characters (openssl rand -base64 32).');
  }
}

function secretKey() {
  const s = process.env.SESSION_SECRET;
  if (!s || s === PLACEHOLDER_SECRET) {
    if (isProd()) throw new Error('SESSION_SECRET must be set to a real value in production');
    return crypto.createHash('sha256').update('yeom-dev-secret').digest();
  }
  return crypto.createHash('sha256').update(s).digest();
}

/**
 * Seal the session with AES-256-GCM: confidential (the token is unreadable
 * even to someone holding the cookie) and authenticated (tampering fails).
 */
function seal(payload) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secretKey(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return [iv, body, cipher.getAuthTag()].map((b) => b.toString('base64url')).join('.');
}

function unseal(value) {
  if (!value) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  try {
    const [iv, body, tag] = parts.map((p) => Buffer.from(p, 'base64url'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', secretKey(), iv);
    decipher.setAuthTag(tag);
    const data = JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8'));
    if (data.expiresAt && Date.now() > data.expiresAt) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(header = '') {
  return Object.fromEntries(
    header
      .split(';')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        const i = p.indexOf('=');
        if (i === -1) return [p, ''];
        // A malformed cookie set by some other app on this host must not break ours.
        try {
          return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))];
        } catch {
          return [p.slice(0, i), ''];
        }
      }),
  );
}

const readSession = (req) => unseal(parseCookies(req.headers.cookie)[COOKIE]);

/**
 * Secure whenever the request arrived over HTTPS (directly or via a proxy), and
 * always in production off localhost. Plain-http localhost is a secure context
 * already, and browsers drop Secure cookies there.
 */
function wantSecureCookie(req) {
  const host = String(req.headers.host || '').split(':')[0];
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  const overHttps = req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket && req.socket.encrypted);
  return overHttps || (isProd() && !isLocal);
}

function setSessionCookie(res, req, payload, maxAgeSec) {
  const flags = ['HttpOnly', 'Path=/', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (wantSecureCookie(req)) flags.push('Secure');
  res.setHeader('Set-Cookie', `${COOKIE}=${seal(payload)}; ${flags.join('; ')}`);
}

function clearSessionCookie(res, req) {
  const flags = ['HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=0'];
  if (wantSecureCookie(req)) flags.push('Secure');
  res.setHeader('Set-Cookie', `${COOKIE}=; ${flags.join('; ')}`);
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

/**
 * The origin the request arrived on. The token is minted referer-bound to it,
 * so every proxied call must present the same value.
 */
function requestOrigin(req) {
  const proto = req.headers['x-forwarded-proto'] || (req.socket && req.socket.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host || req.headers[':authority'];
  if (!host) return (process.env.PUBLIC_ORIGIN || '').replace(/\/$/, '');
  return `${proto}://${host}`;
}

async function generatePortalToken(fetchImpl, username, password, referer) {
  const res = await fetchImpl(`${portalUrl()}/sharing/rest/generateToken`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username, password, client: 'referer', referer, expiration: '480', f: 'json' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data?.token) {
    // The useful part is in `details` (e.g. a lockout notice), not `message`.
    const err = data?.error || {};
    const detail = Array.isArray(err.details) ? err.details.filter(Boolean).join(' ') : '';
    throw new Error(detail || err.message || 'Invalid username or password.');
  }
  return { token: data.token, expiresAt: Number(data.expires) || Date.now() + 480 * 60 * 1000 };
}

async function hydrateUser(fetchImpl, token, referer) {
  try {
    const res = await fetchImpl(`${portalUrl()}/sharing/rest/community/self?f=json&token=${encodeURIComponent(token)}`, {
      headers: { referer },
    });
    const d = await res.json();
    return { username: d.username || '', fullName: d.fullName || d.username || '' };
  } catch {
    return { username: '', fullName: '' };
  }
}

/** Classify a proxied path: 'meta', 'query', or null when it escapes or is not allowlisted. */
function routeKind(rawPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (decoded.includes('..') || decoded.includes('\\')) return null;
  const path = decoded.replace(/\/{2,}/g, '/');
  if (QUERY.test(path)) return { kind: 'query', path };
  if (META.test(path)) return { kind: 'meta', path };
  return null;
}

async function readFormBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) return null;
    chunks.push(c);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}

async function proxy(fetchImpl, req, res, session, route, search) {
  const isPost = req.method === 'POST';
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) return sendJson(res, 405, { error: 'Method not allowed' });
  // Only queries may be posted (ArcGIS posts long ones); nothing else needs a body.
  if (isPost && route.kind !== 'query') return sendJson(res, 405, { error: 'Method not allowed' });

  const query = new URLSearchParams(search);
  query.delete('token');
  let form = null;
  if (isPost) {
    form = await readFormBody(req);
    if (!form) return sendJson(res, 413, { error: 'Request body too large' });
    form.delete('token');
  }

  // Refuse HTML (the Services Directory writes the token into its links).
  const carrier = form && form.has('f') ? form : query;
  const f = (carrier.get('f') || 'json').toLowerCase();
  if (!FORMATS.has(f)) return sendJson(res, 400, { error: 'Unsupported output format' });
  carrier.set('f', f);

  const target = new URL(`${serverUrl()}${route.path}`);
  query.forEach((v, k) => target.searchParams.append(k, v));
  if (form) form.set('token', session.token);
  else target.searchParams.set('token', session.token);

  const headers = { accept: req.headers.accept || '*/*', referer: requestOrigin(req) };
  const init = { method: req.method, headers, redirect: 'manual', signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) };
  if (form) {
    init.body = form.toString();
    headers['content-type'] = 'application/x-www-form-urlencoded';
  }

  let upstream;
  try {
    upstream = await fetchImpl(target, init);
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return sendJson(res, 504, { error: 'GeoHub did not respond in time.' });
    return sendJson(res, 502, { error: `Could not reach GeoHub: ${err.message}` });
  }

  if (/text\/html/i.test(upstream.headers.get('content-type') || '')) {
    return sendJson(res, 502, { error: 'GeoHub returned an unexpected page.' });
  }

  res.statusCode = upstream.status;
  upstream.headers.forEach((value, key) => {
    if (!SKIP_HEADERS.has(key.toLowerCase())) res.setHeader(key, value);
  });
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const buf = Buffer.from(await upstream.arrayBuffer());
  res.setHeader('Content-Length', buf.length);
  res.end(buf);
}

function serveFoodBasket(res, dataDir) {
  const file = join(resolve(dataDir), 'food-basket.geojson');
  let size;
  try {
    size = statSync(file).size;
  } catch {
    return sendJson(res, 404, { error: 'Food basket snapshot has not been generated.' });
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/geo+json');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('Content-Length', size);
  return new Promise((done, fail) => {
    const stream = createReadStream(file);
    stream.on('data', (c) => res.write(c));
    stream.on('end', () => {
      res.end();
      done();
    });
    stream.on('error', fail);
  });
}

export function createAccessMiddleware({ fetchImpl = fetch, dataDir = 'server/data' } = {}) {
  return async function accessMiddleware(req, res, next) {
    const url = new URL(req.url, 'http://local');
    const { pathname } = url;

    try {
      if (pathname === '/api/auth/login' && req.method === 'POST') {
        const body = await readJsonBody(req).catch(() => ({}));
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        if (!username || !password) return sendJson(res, 400, { error: 'Enter your GeoHub username and password.' });
        const referer = requestOrigin(req);
        try {
          const { token, expiresAt } = await generatePortalToken(fetchImpl, username, password, referer);
          const user = await hydrateUser(fetchImpl, token, referer);
          const maxAge = Math.max(60, Math.floor((expiresAt - Date.now()) / 1000));
          setSessionCookie(res, req, { token, ...user, expiresAt }, maxAge);
          return sendJson(res, 200, { authenticated: true, user });
        } catch (err) {
          return sendJson(res, 401, { error: err.message || 'Invalid username or password.' });
        }
      }

      if (pathname === '/api/auth/session' && req.method === 'GET') {
        const s = readSession(req);
        if (!s?.token) return sendJson(res, 200, { authenticated: false });
        return sendJson(res, 200, { authenticated: true, user: { username: s.username, fullName: s.fullName } });
      }

      if (pathname === '/api/auth/logout') {
        clearSessionCookie(res, req);
        return sendJson(res, 200, { authenticated: false });
      }

      if (pathname === '/api/data/food-basket' && req.method === 'GET') {
        if (!readSession(req)?.token) return sendJson(res, 401, { error: 'Not signed in' });
        return await serveFoodBasket(res, dataDir);
      }

      if (pathname === SERVER_PROXY_BASE || pathname.startsWith(`${SERVER_PROXY_BASE}/`)) {
        const session = readSession(req);
        if (!session?.token) return sendJson(res, 401, { error: 'Not signed in' });
        // Inspect the raw request path: URL() would already have resolved "..".
        const rawPath = String(req.url).split('?')[0].slice(SERVER_PROXY_BASE.length) || '/';
        const route = routeKind(rawPath);
        if (!route) return sendJson(res, 403, { error: 'This resource is not available through this app.' });
        return await proxy(fetchImpl, req, res, session, route, url.search);
      }
    } catch (err) {
      // Headers may already be out (e.g. a stream error mid-download): just end.
      if (res.headersSent) return res.end();
      return sendJson(res, 500, { error: err.message });
    }

    if (typeof next === 'function') return next();
    res.statusCode = 404;
    res.end('Not found');
  };
}
