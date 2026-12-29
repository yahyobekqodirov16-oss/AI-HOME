import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // The house plan editor has its own dev server: npm run dev:plan.
  server: { proxy: { '/api': 'http://localhost:3001', '/uy-rejasi': { target: 'http://localhost:5174', ws: true } } },
});
