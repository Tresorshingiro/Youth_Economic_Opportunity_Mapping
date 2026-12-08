import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Vitest globals are off, so Testing Library cannot register its own cleanup.
afterEach(() => {
  cleanup();
  // Each test starts signed out (the portal token lives in sessionStorage).
  if (typeof window !== 'undefined') window.sessionStorage.clear();
});

/** Signs a test in: a portal session in sessionStorage, as lib/portal.ts keeps it. */
export function signInForTest(user = { username: 'jdoe', fullName: 'Jane Doe' }): void {
  window.sessionStorage.setItem('yeom:session', JSON.stringify({ token: 'test-token', expiresAt: Date.now() + 3_600_000, ...user }));
}

// jsdom has no scrolling: a page change scrolls to the top, which would otherwise log "Not implemented".
if (typeof window !== 'undefined') window.scrollTo = (() => undefined) as typeof window.scrollTo;
