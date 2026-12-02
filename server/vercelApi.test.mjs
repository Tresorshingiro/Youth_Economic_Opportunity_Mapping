import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createAccessMiddleware } from './access.mjs';
import { createApiHandler, originalUrl } from '../api/handler.mjs';

const SECRET = { SESSION_SECRET: 'a-test-secret-that-is-long-enough-1234' };

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    headersSent: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    getHeader(k) { return this.headers[k.toLowerCase()]; },
    write(c) { this.body += c.toString(); this.headersSent = true; },
    end(c) { if (c) this.body += c.toString(); this.headersSent = true; this.ended = true; },
  };
}

/** A request as Vercel hands it over: the original path, forwarded host and proto, the body as a stream. */
function fakeReq({ method = 'GET', url, body = '', headers = {} }) {
  const req = Readable.from(body ? [Buffer.from(body)] : []);
  return Object.assign(req, {
    method,
    url,
    headers: { host: 'yeom.vercel.app', 'x-forwarded-host': 'yeom.vercel.app', 'x-forwarded-proto': 'https', ...headers },
    socket: {},
  });
}

const json = (data) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });

describe('originalUrl (vercel.json rewrites /api/<path> to /api/handler?__path=<path>)', () => {
  it('rebuilds the path the browser asked for', () => {
    expect(originalUrl('/api/handler?__path=auth%2Flogin')).toBe('/api/auth/login');
    expect(originalUrl('/api/handler?__path=auth/session')).toBe('/api/auth/session');
  });

  it('keeps the request\'s own query string, without the routing parameter', () => {
    expect(originalUrl('/api/handler?where=1%3D1&__path=portal/srv/rest/services/Hosted/youth_district/FeatureServer/5/query&f=json'))
      .toBe('/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/5/query?where=1%3D1&f=json');
  });

  it('leaves a URL that was not rewritten alone', () => {
    expect(originalUrl('/api/auth/login')).toBe('/api/auth/login');
    expect(originalUrl('/api/handler')).toBe('/api/handler');
  });

  it('cannot be used to climb out of /api: the access code still refuses ".."', async () => {
    process.env.SESSION_SECRET = SECRET.SESSION_SECRET;
    const handler = createApiHandler({ access: createAccessMiddleware({ fetchImpl: async () => json({}) }), env: SECRET });
    const res = fakeRes();
    await handler(fakeReq({ url: '/api/handler?__path=portal/srv/rest/services/../../admin&f=json', headers: { cookie: 'yeom_session=x' } }), res);
    expect([401, 403]).toContain(res.statusCode);
  });
});

describe('Vercel /api function', () => {
  it('signs in through the rewritten URL', async () => {
    process.env.SESSION_SECRET = SECRET.SESSION_SECRET;
    const fetchImpl = async (url) => (String(url).includes('generateToken')
      ? json({ token: 'TKN', expires: Date.now() + 3_600_000 })
      : json({ username: 'u', fullName: 'User' }));
    const handler = createApiHandler({ access: createAccessMiddleware({ fetchImpl }), env: SECRET });
    const res = fakeRes();
    await handler(fakeReq({ method: 'POST', url: '/api/handler?__path=auth/login', body: JSON.stringify({ username: 'u', password: 'p' }) }), res);
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ authenticated: true });
  });

  it('explains a missing SESSION_SECRET instead of crashing', async () => {
    const handler = createApiHandler({ access: createAccessMiddleware(), env: {} });
    const res = fakeRes();
    await handler(fakeReq({ url: '/api/auth/session' }), res);
    expect(res.statusCode).toBe(500);
    expect(res.body).toMatch(/SESSION_SECRET/);
  });

  it('answers 404 to an /api path it does not handle', async () => {
    process.env.SESSION_SECRET = SECRET.SESSION_SECRET;
    const handler = createApiHandler({ access: createAccessMiddleware(), env: SECRET });
    const res = fakeRes();
    await handler(fakeReq({ url: '/api/nothing-here' }), res);
    expect(res.statusCode).toBe(404);
  });

  it('reports a visitor without a cookie as signed out, and refuses the proxy', async () => {
    process.env.SESSION_SECRET = SECRET.SESSION_SECRET;
    const handler = createApiHandler({ access: createAccessMiddleware(), env: SECRET });
    const session = fakeRes();
    await handler(fakeReq({ url: '/api/auth/session' }), session);
    expect(JSON.parse(session.body)).toEqual({ authenticated: false });
    const data = fakeRes();
    await handler(fakeReq({ url: '/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/5/query?where=1%3D1' }), data);
    expect(data.statusCode).toBe(401);
  });

  it('signs in with the token bound to the Vercel origin, then proxies a posted query with it', async () => {
    process.env.SESSION_SECRET = SECRET.SESSION_SECRET;
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      calls.push({ url: String(url), init });
      if (String(url).includes('generateToken')) return json({ token: 'TKN', expires: Date.now() + 3_600_000 });
      if (String(url).includes('community/self')) return json({ username: 'u', fullName: 'User' });
      return json({ features: [] });
    };
    const handler = createApiHandler({ access: createAccessMiddleware({ fetchImpl }), env: SECRET });

    const login = fakeRes();
    await handler(fakeReq({ method: 'POST', url: '/api/auth/login', body: JSON.stringify({ username: 'u', password: 'p' }), headers: { 'content-type': 'application/json' } }), login);
    expect(login.statusCode).toBe(200);
    expect(String(calls[0].init.body)).toContain('referer=https%3A%2F%2Fyeom.vercel.app');
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);

    const query = fakeRes();
    await handler(fakeReq({
      method: 'POST',
      url: '/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/5/query',
      body: 'where=1%3D1&outFields=district&f=json',
      headers: { cookie: cookie.split(';')[0], 'content-type': 'application/x-www-form-urlencoded' },
    }), query);
    expect(query.statusCode).toBe(200);
    const upstream = calls.at(-1);
    expect(upstream.url).toContain('/rest/services/Hosted/youth_district/FeatureServer/5/query');
    expect(upstream.init.body).toContain('token=TKN');
    expect(upstream.init.headers.referer).toBe('https://yeom.vercel.app');
  });
});
