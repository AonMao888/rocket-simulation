import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/* The React app lives in /web and builds into /react-dist, which server.js
   serves at /app. The legacy simulator pages stay at the project root and are
   embedded during the migration. */
export default defineConfig({
  root: 'web',
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000'
    }
  },
  build: {
    outDir: '../react-dist',
    emptyOutDir: true
  }
});
