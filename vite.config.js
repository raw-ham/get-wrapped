import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The React app lives in client/. It builds into public/ so Vercel serves the
// bundle from its CDN (and the local Express server serves it too). During dev,
// /api is proxied to the Node server on port 8000.
export default defineConfig({
  root: 'client',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000'
    },
    fs: { allow: ['..'] }
  },
  build: {
    outDir: '../public',
    emptyOutDir: true
  }
});
