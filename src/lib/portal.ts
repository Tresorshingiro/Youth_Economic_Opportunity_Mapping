/**
 * Sign-in straight to the GeoHub portal, with no server of the app's own: the browser asks the portal for a
 * token (generateToken, bound to this site's address) and calls the feature services with it. The token is
 * kept in sessionStorage, so it ends with the tab; nothing is registered in the portal for this to work.
 */

const env = import.meta.env as Record<string, string | undefined>;
const trim = (s: string) => s.replace(/\/+$/, '');

/** The portal (sign-in) and the server that publishes the feature services. */
const PORTAL = trim(env.VITE_PORTAL_URL || 'https://gh.space.gov.rw/portal');
export const SERVER_URL = trim(env.VITE_SERVER_URL || PORTAL.replace(/\/portal$/, '/server'));
/**
 * Where sign-in is sent. The portal refuses browser calls from other addresses, so `npm run dev` relays them
 * through its own /portal (vite.config.ts); the built app, on the portal's own address, calls it directly.
 */
export const PORTAL_URL = import.meta.env.DEV && import.meta.env.MODE !== 'test' ? `${window.location.origin}${new URL(PORTAL).pathname}` : PORTAL;
/** Every feature service the app reads lives under this. */
export const SERVICES_ROOT = `${SERVER_URL}/rest/services`;

/** How long a token is asked for, in minutes (8 hours, as before). */
const EXPIRATION_MIN = 480;
const KEY = 'yeom:session';

export interface PortalSession {
  token: string;
  /** Milliseconds since 1970. */
  expiresAt: number;
  username: string;
  fullName: string;
}

/** A copy in memory, for when the browser blocks storage. */
let memory: PortalSession | null = null;

function read(): PortalSession | null {
  try {
    const s = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as PortalSession | null;
    return s && typeof s.token === 'string' && s.token && Number.isFinite(s.expiresAt) ? s : null;
  } catch {
    return memory;
  }
}

/** The stored session while its token is still good (a minute of margin), else null. */
export function currentSession(now = Date.now()): PortalSession | null {
  const s = read();
  if (!s) return null;
  if (s.expiresAt - 60_000 <= now) {
    clearSession();
    return null;
  }
  return s;
}

export const currentToken = (): string | null => currentSession()?.token ?? null;

export function clearSession(): void {
  memory = null;
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked: nothing kept */
  }
}

/** The portal's reason, from `details` when it has them (a lockout notice), else `message`. */
function portalError(data: unknown, fallback: string): string {
  const err = (data as { error?: { message?: string; details?: unknown } } | null)?.error;
  if (!err) return fallback;
  const details = Array.isArray(err.details) ? err.details.filter(Boolean).join(' ') : '';
  return details || err.message || fallback;
}

/** Signs in with a GeoHub username and password; stores and returns the session. */
export async function signIn(username: string, password: string): Promise<PortalSession> {
  let data: { token?: string; expires?: number; error?: unknown } = {};
  try {
    const res = await fetch(`${PORTAL_URL}/sharing/rest/generateToken`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        username, password, client: 'referer', referer: window.location.origin, expiration: String(EXPIRATION_MIN), f: 'json',
      }),
    });
    data = await res.json().catch(() => ({}));
  } catch {
    throw new Error('Could not reach the GeoHub portal. Check your connection and try again.');
  }
  if (!data.token) throw new Error(portalError(data, 'Invalid username or password.'));
  const token = data.token;
  const expiresAt = Number(data.expires) || Date.now() + EXPIRATION_MIN * 60_000;

  let user = { username, fullName: username };
  try {
    const res = await fetch(`${PORTAL_URL}/sharing/rest/community/self`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token, f: 'json' }),
    });
    const d = (await res.json()) as { username?: string; fullName?: string };
    user = { username: d.username || username, fullName: d.fullName || d.username || username };
  } catch {
    /* the name is only for display */
  }

  const session: PortalSession = { token, expiresAt, ...user };
  memory = session;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    /* storage blocked: signed in for this page only (kept in memory) */
  }
  return session;
}
