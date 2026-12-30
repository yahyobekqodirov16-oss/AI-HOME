import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // The 3D viewer of the house has its own dev server: npm run dev:3d.
  server: { proxy: { '/api': 'http://localhost:3001', '/uy-3d': { target: 'http://localhost:5174', ws: true } } },
});
