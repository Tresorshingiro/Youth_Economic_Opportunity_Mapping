import { describe, expect, it, vi } from 'vitest';
import { assertSessionSecret, createAccessMiddleware } from './access.mjs';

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
    expect(json().error).toBe('Enter your username and password.');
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

  it('forwards the youth statistics tables and the youth centres behind the Youth page tabs', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    for (const s of ['population_characteristics/FeatureServer/0', 'labor_force/FeatureServer/0', 'economic_activity/FeatureServer/0', 'education/FeatureServer/0', 'neet/FeatureServer/0', 'internet_ict/FeatureServer/0', 'Youth_Centers/FeatureServer/0', 'Youth_Centers/FeatureServer/1']) {
      const { res } = await call(mw, fakeReq({ url: `/api/portal/srv/rest/services/Hosted/${s}/query?where=1%3D1&f=json`, headers: { cookie } }));
      expect(res.statusCode, s).toBe(200);
    }
  });
  it('does not open a service whose name only starts like an allowed one', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: '/api/portal/srv/rest/services/Hosted/education_private/FeatureServer/0/query?f=json', headers: { cookie } }));
    expect(res.statusCode).toBe(403);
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

describe('read-only proxy (review #4, #5)', () => {
  const LAYER = '/api/portal/srv/rest/services/Hosted/Youth_Opportunities/FeatureServer/2';

  it('refuses edit operations', async () => {
    const stub = portalStub();
    const mw = createAccessMiddleware(stub);
    const cookie = await signIn(mw);
    for (const op of ['applyEdits', 'deleteFeatures', 'addFeatures', 'updateFeatures', 'calculate', 'createReplica']) {
      const { res } = await call(mw, fakeReq({ url: `${LAYER}/${op}?where=1%3D1&f=json`, headers: { cookie } }));
      expect(res.statusCode, op).toBe(403);
    }
    expect(stub.calls.some((c) => /applyEdits|deleteFeatures/.test(c.url.pathname))).toBe(false);
  });

  it('allows POST only to query endpoints', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const meta = await call(mw, fakeReq({ method: 'POST', url: `${LAYER}?f=json`, headers: { cookie }, body: 'f=json' }));
    expect(meta.res.statusCode).toBe(405);
    const q = await call(mw, fakeReq({ method: 'POST', url: `${LAYER}/query`, headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' }, body: 'where=1%3D1&f=json' }));
    expect(q.res.statusCode).toBe(200);
  });

  it('rejects f=html so the Services Directory (with the token in its links) is never served', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: `${LAYER}?f=html`, headers: { cookie } }));
    expect(res.statusCode).toBe(400);
  });

  it('defaults a missing f to json', async () => {
    const stub = portalStub();
    const mw = createAccessMiddleware(stub);
    const cookie = await signIn(mw);
    await call(mw, fakeReq({ url: LAYER, headers: { cookie } }));
    expect(stub.calls.at(-1).url.searchParams.get('f')).toBe('json');
  });

  it('never relays an HTML response from upstream', async () => {
    const fetchImpl = vi.fn(async (url) => {
      const u = new URL(String(url));
      if (u.pathname.endsWith('/generateToken')) return jsonResponse({ token: 'SECRET-TOKEN-123', expires: Date.now() + 3600_000 });
      if (u.pathname.endsWith('/community/self')) return jsonResponse({ username: 'jdoe', fullName: 'Jane Doe' });
      return new Response('<html><a href="?token=SECRET-TOKEN-123">x</a></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    });
    const mw = createAccessMiddleware({ fetchImpl });
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: `${LAYER}?f=json`, headers: { cookie } }));
    expect(res.statusCode).toBe(502);
    expect(res.body).not.toContain('SECRET-TOKEN-123');
  });

  it('does not forward an upstream Location header', async () => {
    const fetchImpl = vi.fn(async (url) => {
      const u = new URL(String(url));
      if (u.pathname.endsWith('/generateToken')) return jsonResponse({ token: 'SECRET-TOKEN-123', expires: Date.now() + 3600_000 });
      if (u.pathname.endsWith('/community/self')) return jsonResponse({ username: 'jdoe', fullName: 'Jane Doe' });
      return new Response('{}', { status: 302, headers: { 'content-type': 'application/json', location: 'https://gh.space.gov.rw/x?token=SECRET-TOKEN-123' } });
    });
    const mw = createAccessMiddleware({ fetchImpl });
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: `${LAYER}?f=json`, headers: { cookie } }));
    expect(res.headers.location).toBeUndefined();
  });

  it('answers 504 when the data server times out', async () => {
    const fetchImpl = vi.fn(async (url) => {
      const u = new URL(String(url));
      if (u.pathname.endsWith('/generateToken')) return jsonResponse({ token: 'SECRET-TOKEN-123', expires: Date.now() + 3600_000 });
      if (u.pathname.endsWith('/community/self')) return jsonResponse({ username: 'jdoe', fullName: 'Jane Doe' });
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    });
    const mw = createAccessMiddleware({ fetchImpl });
    const cookie = await signIn(mw);
    const { res } = await call(mw, fakeReq({ url: `${LAYER}?f=json`, headers: { cookie } }));
    expect(res.statusCode).toBe(504);
  });
});

describe('session secret and cookie flags (review #6)', () => {
  it('refuses to run without a real SESSION_SECRET', () => {
    expect(() => assertSessionSecret({})).toThrow(/SESSION_SECRET/);
    expect(() => assertSessionSecret({ SESSION_SECRET: 'change-this-in-production' })).toThrow(/SESSION_SECRET/);
    expect(() => assertSessionSecret({ SESSION_SECRET: 'short' })).toThrow(/SESSION_SECRET/);
    expect(() => assertSessionSecret({ SESSION_SECRET: 'a-long-random-secret-value-0123456789' })).not.toThrow();
  });

  it('marks the cookie Secure when the request arrived over HTTPS', async () => {
    const mw = createAccessMiddleware(portalStub());
    const { res } = await call(mw, fakeReq({
      method: 'POST', url: '/api/auth/login', body: { username: 'jdoe', password: 'pw' },
      headers: { host: 'youth.example.rw', 'x-forwarded-proto': 'https' },
    }));
    expect(String(res.headers['set-cookie'])).toMatch(/; Secure/);
  });
});

describe('robustness (review #12)', () => {
  it('ignores a malformed foreign cookie', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const { res, json } = await call(mw, fakeReq({ url: '/api/auth/session', headers: { cookie: `junk=%E0; ${cookie}` } }));
    expect(res.statusCode).toBe(200);
    expect(json().authenticated).toBe(true);
  });
});

describe('food basket, health and mining services', () => {
  const HOSTED = '/api/portal/srv/rest/services/Hosted';

  it('forwards queries to the food basket, health, mining and village boundary layers', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    for (const path of ['FoodBasketSitesJoined/FeatureServer/0', 'HealthPosts/FeatureServer/1', 'HealthCenters/FeatureServer/1', 'RW_Mining_Register_Admin/FeatureServer/1', 'Rwanda_Village_to_Province_Administrative_Boundaries/FeatureServer/53', 'District_Labour_Force_Indicators_2025/FeatureServer/2', 'Rwanda_Districts_Population_From_NISR/FeatureServer/2']) {
      const { res } = await call(mw, fakeReq({ url: `${HOSTED}/${path}/query?where=1%3D1&f=json`, headers: { cookie } }));
      expect(res.statusCode, path).toBe(200);
    }
  });

  it('forwards queries to Education_Facilities (outside Hosted/) but no other non-hosted service', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    for (const id of [2, 4]) {
      const { res } = await call(mw, fakeReq({ url: `/api/portal/srv/rest/services/Education_Facilities/FeatureServer/${id}/query?where=1%3D1&f=json`, headers: { cookie } }));
      expect(res.statusCode, String(id)).toBe(200);
    }
    const other = await call(mw, fakeReq({ url: '/api/portal/srv/rest/services/Other/FeatureServer/0/query?f=json', headers: { cookie } }));
    expect(other.res.statusCode).toBe(403);
  });

  it('forwards queries to the agriculture flagship table, the coffee washing stations, the markets and the industrial parks', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    for (const path of ['agriculture_flagship_project/FeatureServer/29', 'Agriculture_Cooperatives/FeatureServer/0','Coffee_Washing_Stations/FeatureServer/0', 'Tea_Factory/FeatureServer/0', 'Coffee_trees_per_Sector/FeatureServer/0', 'markets/FeatureServer/0', 'Industrial_parks/FeatureServer/10', 'Village_Unemployed_Job_Seekers/FeatureServer/9', 'Government_Project/FeatureServer/20']) {
      const { res } = await call(mw, fakeReq({ url: `/api/portal/srv/rest/services/Hosted/${path}/query?where=1%3D1&f=json`, headers: { cookie } }));
      expect(res.statusCode, path).toBe(200);
    }
  });

  it('forwards the clinic and hospital layers of Detect_Mining, and no other layer of it', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    for (const id of [2, 5]) {
      const { res } = await call(mw, fakeReq({ url: `/api/portal/srv/rest/services/Detect_Mining/FeatureServer/${id}/query?where=1%3D1&f=json`, headers: { cookie } }));
      expect(res.statusCode, String(id)).toBe(200);
    }
    for (const id of [0, 10, 25]) {
      const { res } = await call(mw, fakeReq({ url: `/api/portal/srv/rest/services/Detect_Mining/FeatureServer/${id}/query?where=1%3D1&f=json`, headers: { cookie } }));
      expect(res.statusCode, String(id)).toBe(403);
    }
  });

  it('still refuses the other mining services and the old snapshot route', async () => {
    const mw = createAccessMiddleware(portalStub());
    const cookie = await signIn(mw);
    const other = await call(mw, fakeReq({ url: `${HOSTED}/RW_MiningSites_Monitor/FeatureServer/0/query?f=json`, headers: { cookie } }));
    expect(other.res.statusCode).toBe(403);
    // The bundled snapshot is gone: the route is no longer the access server's.
    const old = await call(mw, fakeReq({ url: '/api/data/food-basket', headers: { cookie } }));
    expect(old.next).toHaveBeenCalled();
  });
});

describe('other routes', () => {
  it('calls next() for paths it does not own', async () => {
    const mw = createAccessMiddleware(portalStub());
    const { next } = await call(mw, fakeReq({ url: '/youth' }));
    expect(next).toHaveBeenCalled();
  });
});
