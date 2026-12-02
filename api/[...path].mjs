/**
 * Vercel function for everything under /api: sign-in, session, sign-out and the allowlisted proxy to the
 * portal's map server. The same access code as the Node server (server/access.mjs); Vercel serves the
 * built app itself from dist/.
 *
 * A catch-all file name, so Vercel routes /api/... here with the original path in req.url (no rewrite).
 * Sessions live in the encrypted cookie, not in memory, so any instance can answer any request.
 */
import { assertSessionSecret, createAccessMiddleware } from '../server/access.mjs';

/** The request handler, exported for tests. */
export function createApiHandler({ access = createAccessMiddleware(), env = process.env } = {}) {
  return async function handler(req, res) {
    try {
      assertSessionSecret(env);
    } catch {
      // Say what is wrong without echoing any value: set SESSION_SECRET in the Vercel project settings.
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.end(JSON.stringify({ error: 'The server is not configured (SESSION_SECRET is missing).' }));
    }
    try {
      await access(req, res, () => {
        // An /api path the access code does not handle.
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ error: 'Not found' }));
      });
    } catch {
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    }
  };
}

export default createApiHandler();
