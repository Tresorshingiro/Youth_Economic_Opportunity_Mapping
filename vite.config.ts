import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Writes dist/web.config for IIS, with the app's folder filled in. */
function iisConfig(base: string): Plugin {
  return {
    name: 'yeom-iis-web-config',
    apply: 'build',
    generateBundle() {
      const source = readFileSync(new URL('./scripts/web.config.template', import.meta.url), 'utf8').replaceAll('__BASE__', base);
      this.emitFile({ type: 'asset', fileName: 'web.config', source });
    },
  };
}

/**
 * The app is a static site: it signs in to the GeoHub portal and reads the feature services from the browser.
 * It is served from https://gh.space.gov.rw/youth-mapping/ (BASE_PATH changes the folder).
 */
const base = `/${(process.env.BASE_PATH ?? 'youth-mapping').replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');

export default defineConfig({
  base,
  plugins: [react(), iisConfig(base)],
  // In development only: the portal does not answer browser calls from other addresses (no CORS), so sign-in
  // goes through the dev server. On gh.space.gov.rw the app and the portal share an address and need nothing.
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/portal/sharing/rest': { target: 'https://gh.space.gov.rw', changeOrigin: true, secure: true } },
  },
  // @arcgis/core ships large chunks by design; they load only after sign-in.
  build: { chunkSizeWarningLimit: 2500 },
});
