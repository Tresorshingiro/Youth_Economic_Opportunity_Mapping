import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHandler } from './index.mjs';

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    headersSent: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    write(c) { this.body += c.toString(); this.headersSent = true; },
    end(c) { if (c) this.body += c.toString(); this.headersSent = true; this.ended = true; },
    on() {}, once() {}, emit() {}, removeListener() {},
  };
}

const dist = mkdtempSync(join(tmpdir(), 'yeom-dist-'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><title>app</title>');

describe('production handler (review #1)', () => {
  it('answers 400 to a malformed path instead of crashing', async () => {
    const handler = createHandler({ distDir: dist, access: (_req, _res, next) => next() });
    const res = fakeRes();
    await handler({ method: 'GET', url: '/%E0', headers: { host: 'localhost' } }, res);
    expect(res.statusCode).toBe(400);
  });

  it('turns a rejected middleware promise into a 500 instead of an unhandled rejection', async () => {
    const handler = createHandler({ distDir: dist, access: async () => { throw new Error('boom'); } });
    const res = fakeRes();
    await handler({ method: 'GET', url: '/api/x', headers: { host: 'localhost' } }, res);
    expect(res.statusCode).toBe(500);
    expect(res.ended).toBe(true);
  });
});
