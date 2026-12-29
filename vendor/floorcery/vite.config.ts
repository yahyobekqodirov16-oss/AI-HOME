import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

/** Built into the Mini App's own output, so that both share one address and one storage. */
export default defineConfig({
  base: '/uy-rejasi/',
  plugins: [vue(), tailwindcss()],
  build: { target: 'es2022', outDir: '../../dist/uy-rejasi', emptyOutDir: true },
});
