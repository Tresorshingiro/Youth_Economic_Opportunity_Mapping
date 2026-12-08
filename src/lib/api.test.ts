import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthExpiredError, SERVICES, arcgisJson, countByDistrict, countByDistrictName, countByField, fetchDistrictShapes, idsInArea, layerUrl, queryAll, setAuthExpiredHandler } from './api';
import { signInForTest } from '../test/setup';

function mockFetch(...bodies: Array<{ status?: number; body: unknown }>) {
  const fn = vi.fn();
  for (const b of bodies) {
    fn.mockResolvedValueOnce(new Response(JSON.stringify(b.body), { status: b.status ?? 200, headers: { 'content-type': 'application/json' } }));
  }
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => signInForTest());
afterEach(() => {
  vi.unstubAllGlobals();
  setAuthExpiredHandler(null);
});

describe('SERVICES and layerUrl', () => {
  it('reads the feature services straight from the GeoHub server', () => {
    expect(SERVICES.youth).toBe('https://gh.space.gov.rw/server/rest/services/Hosted/youth_district/FeatureServer/5');
    expect(layerUrl(SERVICES.youth)).toBe(SERVICES.youth);
  });
});

describe('arcgisJson', () => {
  it('adds f=json and the signed-in user\'s token', async () => {
    const f = mockFetch({ body: { ok: 1 } });
    await arcgisJson('https://gh.space.gov.rw/server/rest/services/a', { where: '1=1' });
    const url = String(f.mock.calls[0][0]);
    expect(url).toContain('f=json');
    expect(url).toContain('where=1%3D1');
    expect(url).toContain('token=test-token');
  });

  it('puts the token in the body of a POST, not in the address', async () => {
    const f = mockFetch({ body: { ok: 1 } });
    await arcgisJson('https://gh.space.gov.rw/server/rest/services/a/query', { where: '1=1' }, 'POST');
    const [url, init] = f.mock.calls[0];
    expect(String(url)).not.toContain('token');
    expect(String(init.body)).toContain('token=test-token');
  });

  it('sends a signed-out user to sign-in without calling the server', async () => {
    window.sessionStorage.clear();
    const handler = vi.fn();
    setAuthExpiredHandler(handler);
    const f = mockFetch({ body: { ok: 1 } });
    await expect(arcgisJson('/x', {})).rejects.toBeInstanceOf(AuthExpiredError);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(f).not.toHaveBeenCalled();
  });

  it('treats a 200 body with error code 498 as an expired session', async () => {
    mockFetch({ body: { error: { code: 498, message: 'Invalid token.' } } });
    await expect(arcgisJson('/x', {})).rejects.toBeInstanceOf(AuthExpiredError);
  });

  it('treats error code 499 as an expired session', async () => {
    mockFetch({ body: { error: { code: 499, message: 'Token Required' } } });
    await expect(arcgisJson('/x', {})).rejects.toBeInstanceOf(AuthExpiredError);
  });

  it('treats HTTP 401 as an expired session and notifies the handler', async () => {
    const handler = vi.fn();
    setAuthExpiredHandler(handler);
    mockFetch({ status: 401, body: { error: 'Not signed in' } });
    await expect(arcgisJson('/x', {})).rejects.toBeInstanceOf(AuthExpiredError);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('gives every request a timeout so one stalled layer cannot hang the page (review #3)', async () => {
    const f = mockFetch({ body: { ok: 1 } });
    await arcgisJson('/x', {});
    expect(f.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('surfaces other ArcGIS errors by message', async () => {
    mockFetch({ body: { error: { code: 400, message: 'Invalid query' } } });
    await expect(arcgisJson('/x', {})).rejects.toThrow('Invalid query');
  });
});

describe('countByDistrict', () => {
  it('parses grouped statistics and skips null district ids', async () => {
    const f = mockFetch({
      body: { features: [{ attributes: { district_id: '12', n: 5 } }, { attributes: { district_id: null, n: 2 } }] },
    });
    const counts = await countByDistrict('/layer/0');
    expect([...counts]).toEqual([['12', 5]]);
    const url = String(f.mock.calls[0][0]);
    expect(url).toContain('/layer/0/query');
    expect(url).toContain('groupByFieldsForStatistics=district_id');
  });
});

describe('countByDistrictName (layers that store the district name only)', () => {
  it('groups by the name field and maps names to ids, ignoring case', async () => {
    const f = mockFetch({
      body: {
        features: [
          { attributes: { district: 'Nyagatare', n: 32 } },
          { attributes: { district: 'NYAGATARE', n: 1 } },
          { attributes: { district: 'Gasabo', n: 92 } },
          { attributes: { district: 'Atlantis', n: 4 } },
        ],
      },
    });
    const counts = await countByDistrictName('/layer/4', new Map([['74', 'Nyagatare'], ['12', 'Gasabo']]));
    expect(Object.fromEntries(counts)).toEqual({ '74': 33, '12': 92 });
    expect(String(f.mock.calls[0][0])).toContain('groupByFieldsForStatistics=district');
  });
});

describe('fetchDistrictShapes', () => {
  it('returns each district outline in WGS84', async () => {
    const f = mockFetch({ body: { features: [{ attributes: { district_id: '11', district: 'Nyarugenge' }, geometry: { rings: [[[30, -2], [30.1, -2], [30, -1.9], [30, -2]]] } }] } });
    const shapes = await fetchDistrictShapes();
    expect(shapes).toEqual([{ id: '11', name: 'Nyarugenge', rings: [[[30, -2], [30.1, -2], [30, -1.9], [30, -2]]] }]);
    const url = String(f.mock.calls[0][0]);
    expect(url).toContain('outSR=4326');
    expect(url).toContain('returnGeometry=true');
  });
});

describe('queryAll', () => {
  it('follows exceededTransferLimit pages', async () => {
    const f = mockFetch(
      { body: { features: [{ attributes: { a: 1 } }, { attributes: { a: 2 } }], exceededTransferLimit: true } },
      { body: { features: [{ attributes: { a: 3 } }] } },
    );
    const rows = await queryAll('/layer/5');
    expect(rows).toEqual([{ a: 1 }, { a: 2 }, { a: 3 }]);
    expect(String(f.mock.calls[1][0])).toContain('resultOffset=2');
  });
});

describe('idsInArea', () => {
  it('keeps points and outlines whose spot falls inside the area', async () => {
    const square = (x: number, y: number) => [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]];
    mockFetch({ body: { features: [
      { attributes: { objectid: 1 }, geometry: { x: 0.5, y: 0.5 } },
      { attributes: { objectid: 2 }, geometry: { x: 3, y: 3 } },
      { attributes: { objectid: 3 }, geometry: { rings: square(0.2, 0.2).map((r) => r.map(([x, y]) => [x * 0.5, y * 0.5])) } },
      { attributes: { objectid: 4 }, geometry: { rings: square(5, 5) } },
    ] } });
    expect(await idsInArea('/layer', square(0, 0))).toEqual([1, 3]);
  });
});

describe('countByField', () => {
  it('counts records per value, most first, with blanks as "Not recorded"', async () => {
    const fetch = mockFetch({ body: { features: [
      { attributes: { commodity: 'Coltan', n: 4 } },
      { attributes: { commodity: '  ', n: 2 } },
      { attributes: { commodity: 'Cassiterite', n: 9 } },
      { attributes: { commodity: null, n: 1 } },
    ] } });
    expect(await countByField('/layer', 'commodity', "kind = 'x'")).toEqual([
      { value: 'Cassiterite', count: 9 },
      { value: 'Coltan', count: 4 },
      { value: 'Not recorded', count: 3 },
    ]);
    const url = String(fetch.mock.calls[0][0]);
    expect(url).toContain('groupByFieldsForStatistics=commodity');
  });
});
