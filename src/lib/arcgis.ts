import esriConfig from '@arcgis/core/config';

/**
 * Must be imported before any map is created. Assets come from the CDN that
 * matches the installed @arcgis/core version; without this the view stays blank
 * under Vite. No API key and no IdentityManager: the proxy supplies the token.
 */
esriConfig.assetsPath = 'https://js.arcgis.com/4.34/@arcgis/core/assets';
esriConfig.request.useIdentity = false;
