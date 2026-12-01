import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAccessMiddleware } from './access.mjs';

/** Minimal stand-ins for node's IncomingMessage / ServerResponse. */
function fakeReq({ method = 'GET', url = '/', headers = {}, body } = {}) {
  const chunks = body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))];
  return {
    method,
    url,
    headers: { host: 'localhost:5173', ...headers },
    socket: { encrypted: false },
    async *[Symbol.asyncIterator]() {
      for (const c of chunks) yield c;
    },
  };
}

function fakeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    ended: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    getHeader(k) { return this.headers[k.toLowerCase()]; },
    removeHeader(k) { delete this.headers[k.toLowerCase()]; },
    write(chunk) { this.body += chunk.toString(); },
    end(chunk) { if (chunk) this.body += chunk.toString(); this.ended = true; },
  };
  return res;
}

async function call(mw, req) {
  const res = fakeRes();
  const next = vi.fn();
  await mw(req, res, next);
  return { res, next, json: () => JSON.parse(res.body) };
}

function jsonResponse(data, init = {}) {
  return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' }, ...init });
}

/** A fetch stub that mints a token, answers community/self, and echoes proxied calls. */
function portalStub() {
  const calls = [];
  const fetchImpl = vi.fn(async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push({ url: u, init });
    if (u.pathname.endsWith('/sharing/rest/generateToken')) return jsonResponse({ token: 'SECRET-TOKEN-123', expires: Date.now() + 3600_000 });
    if (u.pathname.endsWith('/sharing/rest/community/self')) return jsonResponse({ username: 'jdoe', fullName: 'Jane Doe' });
    return jsonResponse({ name: 'youth_district_population' });
  });
  return { fetchImpl, calls };
}

async function signIn(mw) {
  const { res } = await call(mw, fakeReq({ method: 'POST', url: '/api/auth/login', body: { username: 'jdoe', password: 'pw' } }));
  const cookie = String(res.headers['set-cookie']).split(';')[0];
  return cookie;
}

const YOUTH = '/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/5?f=json';

describe('login', () => {
  it('rejects a missing password with 400', async () => {
    const mw = createAccessMiddleware(portalStub());
    const { res, json } = await call(mw, fakeReq({ method: 'POST', url: '/api/auth/login', body: { username: 'jdoe' } }));
    expect(res.statusCode).toBe(400);
    expect(json().error).toBe('Enter your GeoHub username and password.');
  });

  it('sets an HttpOnly yeom_session cookie and never returns the token', async () => {
    const mw = createAccessMiddleware(portalStub());
    const { res } = await call(mw, fakeReq({ method: 'POST', url: '/api/auth/login', body: { username: 'jdoe', password: 'pw' } }));
    expect(res.statusCode).toBe(200);
    expect(String(res.headers['set-cookie'])).toMatch(/^yeom_session=.+HttpOnly/);
    expect(res.body).not.toContain('SECRET-TOKEN-123');
    expect(JSON.parse(res.body)).not.toHaveProperty('token');
    expect(JSON.parse(res.body).user).toEqual({ username: 'jdoe', fullName: 'Jane Doe' });
  });

  it('does not expose the token inside the cookie value', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const raw = decodeURIComponent(cookie.split('=')[1]);
    expect(Buffer.from(raw.split('.')[0], 'base64url').toString()).not.toContain('SECRET-TOKEN-123');
  });

  it('passes the portal error detail through on failure', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: { message: 'Unable to generate token.', details: ['Invalid username or password.'] } }));
    const mw = createAccessMiddleware({ fetchImpl });
    const { res, json } = await call(mw, fakeReq({ method: 'POST', url: '/api/auth/login', body: { username: 'x', password: 'y' } }));
    expect(res.statusCode).toBe(401);
    expect(json().error).toBe('Invalid username or password.');
  });
});

describe('session', () => {
  it('reports signed in after login and signed out with a tampered cookie', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const ok = await call(mw, fakeReq({ url: '/api/auth/session', headers: { cookie } }));
    expect(ok.json()).toEqual({ authenticated: true, user: { username: 'jdoe', fullName: 'Jane Doe' } });

    const tampered = cookie.slice(0, -3) + 'abc';
    const bad = await call(mw, fakeReq({ url: '/api/auth/session', headers: { cookie: tampered } }));
    expect(bad.json()).toEqual({ authenticated: false });
  });
});

describe('proxy', () => {
  it('returns 401 without a session', async () => {
    const mw = createAccessMiddleware(portalStub());
    const { res } = await call(mw, fakeReq({ url: YOUTH }));
    expect(res.statusCode).toBe(401);
  });

  it('returns 403 for a service outside the allowlist, even when signed in', async () => {
    const stub = portalStub();
    const mw = createAccessMiddleware(stub);
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: '/api/portal/srv/rest/services/Hosted/Other/FeatureServer?f=json', headers: { cookie } }));
    expect(res.statusCode).toBe(403);
    expect(stub.calls.some((c) => c.url.pathname.includes('/Hosted/Other'))).toBe(false);
  });

  it('rejects path traversal out of the allowlist', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: '/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/../../Other/FeatureServer', headers: { cookie } }));
    expect(res.statusCode).toBe(403);
  });

  it('forwards the session token and the request origin as Referer, replacing a caller token', async () => {
    const stub = portalStub();
    const mw = createAccessMiddleware(stub);
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: `${YOUTH}&token=EVIL`, headers: { cookie } }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).name).toBe('youth_district_population');
    const upstream = stub.calls.at(-1);
    expect(upstream.url.origin + upstream.url.pathname).toBe('https://gh.space.gov.rw/server/rest/services/Hosted/youth_district/FeatureServer/5');
    expect(upstream.url.searchParams.getAll('token')).toEqual(['SECRET-TOKEN-123']);
    expect(upstream.init.headers.referer).toBe('http://localhost:5173');
  });

  it('allows /rest/info', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: '/api/portal/srv/rest/info?f=json', headers: { cookie } }));
    expect(res.statusCode).toBe(200);
  });
});

describe('food basket data', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'yeom-'));
  writeFileSync(join(dataDir, 'food-basket.geojson'), '{"type":"FeatureCollection","features":[]}');

  it('returns 401 without a session', async () => {
    const mw = createAccessMiddleware({ ...portalStub(), dataDir });
    const { res } = await call(mw, fakeReq({ url: '/api/data/food-basket' }));
    expect(res.statusCode).toBe(401);
  });

  it('serves the snapshot as geo+json to a signed-in session', async () => {
    const mw = createAccessMiddleware({ ...portalStub(), dataDir });
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: '/api/data/food-basket', headers: { cookie } }));
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/geo+json');
    expect(JSON.parse(res.body).type).toBe('FeatureCollection');
  });
});

describe('other routes', () => {
  it('calls next() for paths it does not own', async () => {
    const mw = createAccessMiddleware(portalStub());
    const { next } = await call(mw, fakeReq({ url: '/youth' }));
    expect(next).toHaveBeenCalled();
  });
});
