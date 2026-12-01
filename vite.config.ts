import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error plain ESM module without type declarations
import { createAccessMiddleware } from './server/access.mjs';

/** Mounts the same access server used in production, so dev runs signed-in too. */
function accessServer(): Plugin {
  return {
    name: 'yeom-access-server',
    configureServer(server) {
      server.middlewares.use(createAccessMiddleware({ dataDir: 'server/data' }));
    },
  };
}

export default defineConfig({
  plugins: [react(), accessServer()],
  server: { port: 5173, strictPort: true },
  // @arcgis/core ships large chunks by design; they load only after sign-in.
  build: { chunkSizeWarningLimit: 2500 },
});
