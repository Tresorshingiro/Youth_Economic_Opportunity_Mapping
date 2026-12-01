import { notifyAuthExpired } from './api';

type RequestInterceptor = __esri.RequestInterceptor;

const EXPIRED_CODES = new Set([401, 498, 499]);

/**
 * The map layers fetch from the proxy themselves, so arcgisJson never sees
 * their failures. This interceptor routes an expired session on any map
 * request to the same sign-in redirect.
 */
export const authInterceptor: RequestInterceptor = {
  urls: /\/api\/portal\/srv\//,
  after(response) {
    const code = (response?.data as { error?: { code?: number } } | undefined)?.error?.code;
    if (code !== undefined && EXPIRED_CODES.has(code)) notifyAuthExpired();
  },
  error(err) {
    const details = (err as { details?: { httpStatus?: number } } | undefined)?.details;
    if (details?.httpStatus !== undefined && EXPIRED_CODES.has(details.httpStatus)) notifyAuthExpired();
  },
};
