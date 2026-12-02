/**
 * Vercel function for everything under /api: sign-in, session, sign-out and the allowlisted proxy to the
 * portal's map server. The same access code as the Node server (server/access.mjs); Vercel serves the
 * built app itself from dist/.
 *
 * vercel.json rewrites /api/<path> to /api/handler?__path=<path>, keeping the request's own query string.
 * The original URL is rebuilt here, so the access code sees exactly what the Node server would.
 * Sessions live in the encrypted cookie, not in memory, so any instance can answer any request.
 */
import { assertSessionSecret, createAccessMiddleware } from '../server/access.mjs';

/** The URL the browser asked for, from the rewritten one (or unchanged when it was not rewritten). */
export function originalUrl(url) {
  const q = url.indexOf('?');
  const path = q < 0 ? url : url.slice(0, q);
  if (path !== '/api/handler' && path !== '/api/handler/') return url;
  const params = new URLSearchParams(q < 0 ? '' : url.slice(q + 1));
  const routed = params.get('__path');
  if (routed === null) return url;
  params.delete('__path');
  const rest = params.toString();
  return `/api/${routed.replace(/^\/+/, '')}${rest ? `?${rest}` : ''}`;
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

/** The request handler, exported for tests. */
export function createApiHandler({ access = createAccessMiddleware(), env = process.env } = {}) {
  return async function handler(req, res) {
    try {
      assertSessionSecret(env);
    } catch {
      // Say what is wrong without echoing any value: set SESSION_SECRET in the Vercel project settings.
      return sendJson(res, 500, { error: 'The server is not configured (SESSION_SECRET is missing).' });
    }
    req.url = originalUrl(String(req.url || '/'));
    try {
      // An /api path the access code does not handle.
      await access(req, res, () => sendJson(res, 404, { error: 'Not found' }));
    } catch {
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    }
  };
}

export default createApiHandler();
