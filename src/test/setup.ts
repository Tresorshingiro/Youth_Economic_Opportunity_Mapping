import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Vitest globals are off, so Testing Library cannot register its own cleanup.
afterEach(() => cleanup());

// jsdom has no scrolling: a page change scrolls to the top, which would otherwise log "Not implemented".
if (typeof window !== 'undefined') window.scrollTo = (() => undefined) as typeof window.scrollTo;
