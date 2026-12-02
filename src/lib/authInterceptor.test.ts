import { afterEach, describe, expect, it, vi } from 'vitest';
import { authInterceptor } from './authInterceptor';
import { setAuthExpiredHandler } from './api';

afterEach(() => setAuthExpiredHandler(null));

describe('authInterceptor (review #2)', () => {
  it('applies only to proxied portal requests', () => {
    const re = authInterceptor.urls as RegExp;
    expect(re.test('http://localhost:5173/api/portal/srv/rest/services/Hosted/youth_district/FeatureServer/5/query')).toBe(true);
    expect(re.test('https://a.basemaps.cartocdn.com/light_all/7/1/1.png')).toBe(false);
  });

  it('sends the user to sign-in when a map request comes back 401', () => {
    const handler = vi.fn();
    setAuthExpiredHandler(handler);
    authInterceptor.error!({ details: { httpStatus: 401 } } as never);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('sends the user to sign-in on an ArcGIS 498 error', () => {
    const handler = vi.fn();
    setAuthExpiredHandler(handler);
    authInterceptor.error!({ details: { messageCode: 'Invalid Token', httpStatus: 498 } } as never);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('catches a 200 response whose body is an expired-token error', () => {
    const handler = vi.fn();
    setAuthExpiredHandler(handler);
    authInterceptor.after!({ data: { error: { code: 499, message: 'Token Required' } } } as never);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('ignores ordinary failures and successes', () => {
    const handler = vi.fn();
    setAuthExpiredHandler(handler);
    authInterceptor.error!({ details: { httpStatus: 500 } } as never);
    authInterceptor.after!({ data: { features: [] } } as never);
    expect(handler).not.toHaveBeenCalled();
  });
});
