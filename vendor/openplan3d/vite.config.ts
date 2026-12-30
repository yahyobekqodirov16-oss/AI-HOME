import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { catalogAssets } from './tooling/catalog-assets.mjs';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** Built into the Mini App's own output, so that both share one address. */
export default defineConfig({
  base: '/uy-3d/',
  publicDir: 'static',
  plugins: [catalogAssets()],
  resolve: { alias: { $lib: at('./src/lib'), '$app/paths': at('./src/paths.ts') } },
  build: { target: 'es2022', outDir: '../../dist/uy-3d', emptyOutDir: true, copyPublicDir: false },
});
