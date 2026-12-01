import esriConfig from '@arcgis/core/config';
import { authInterceptor } from './authInterceptor';

/**
 * Must be imported before any map is created. Assets come from the CDN that
 * matches the installed @arcgis/core version; without this the view stays blank
 * under Vite. No API key and no IdentityManager: the proxy supplies the token,
 * and the interceptor sends an expired session back to sign-in.
 */
esriConfig.assetsPath = 'https://js.arcgis.com/4.34/@arcgis/core/assets';
esriConfig.request.useIdentity = false;
if (!esriConfig.request.interceptors?.includes(authInterceptor)) esriConfig.request.interceptors?.push(authInterceptor);
