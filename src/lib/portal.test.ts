import { afterEach, describe, expect, it, vi } from 'vitest';
import { SERVICES_ROOT, clearSession, currentSession, currentToken, signIn } from './portal';
import { signInForTest } from '../test/setup';

const respond = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('portal session', () => {
  it('reads the services from the GeoHub server by default', () => {
    expect(SERVICES_ROOT).toBe('https://gh.space.gov.rw/server/rest/services');
  });

  it('keeps a token until a minute before it expires, then forgets it', () => {
    signInForTest();
    expect(currentToken()).toBe('test-token');
    expect(currentSession(Date.now() + 3_600_000 - 30_000)).toBeNull();
    expect(window.sessionStorage.getItem('yeom:session')).toBeNull();
  });

  it('forgets the token on sign-out', () => {
    signInForTest();
    clearSession();
    expect(currentToken()).toBeNull();
  });

  it('signs in with the portal, bound to this site, and stores no password', async () => {
    const expires = Date.now() + 8 * 3_600_000;
    const f = vi.fn(async (url: string, _init?: RequestInit) => (String(url).endsWith('/generateToken') ? respond({ token: 'abc', expires }) : respond({ username: 'jdoe', fullName: 'Jane Doe' })));
    vi.stubGlobal('fetch', f);
    const s = await signIn('jdoe', 'secret');
    expect(s).toEqual({ token: 'abc', expiresAt: expires, username: 'jdoe', fullName: 'Jane Doe' });
    const body = new URLSearchParams(String(f.mock.calls[0][1]?.body));
    expect(body.get('referer')).toBe(window.location.origin);
    expect(body.get('expiration')).toBe('480');
    expect(window.sessionStorage.getItem('yeom:session')).not.toContain('secret');
  });

  it('gives the portal lockout notice from its details', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond({ error: { code: 400, message: 'Unable to generate token.', details: ['Too many invalid logins.'] } })));
    await expect(signIn('jdoe', 'x')).rejects.toThrow('Too many invalid logins.');
    expect(currentToken()).toBeNull();
  });

  it('says so when the portal cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(signIn('jdoe', 'x')).rejects.toThrow(/could not reach the geohub portal/i);
  });
});
