import { notifyAuthExpired } from './api';
import { SERVER_URL, currentToken } from './portal';

type RequestInterceptor = __esri.RequestInterceptor;

const EXPIRED_CODES = new Set([401, 498, 499]);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The map layers fetch from the GeoHub server themselves, so arcgisJson never sees their requests. This
 * interceptor adds the signed-in user's token to them, and routes an expired session to sign-in.
 */
export const authInterceptor: RequestInterceptor = {
  urls: new RegExp(`^${escape(SERVER_URL)}/rest/services/`),
  before(params) {
    const token = currentToken();
    if (!token) return;
    const opts = (params.requestOptions ??= {});
    opts.query = { ...(opts.query as Record<string, unknown> | undefined), token };
  },
  after(response) {
    const code = (response?.data as { error?: { code?: number } } | undefined)?.error?.code;
    if (code !== undefined && EXPIRED_CODES.has(code)) notifyAuthExpired();
  },
  error(err) {
    const details = (err as { details?: { httpStatus?: number } } | undefined)?.details;
    if (details?.httpStatus !== undefined && EXPIRED_CODES.has(details.httpStatus)) notifyAuthExpired();
  },
};
