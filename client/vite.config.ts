import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// The Express server (src/server/server.ts) serves the built client from client/dist and keeps serving
// the legacy runtime + 3D assets from public/. In dev, Vite proxies everything it does not own to it.
const backend = process.env.OFFICE_BACKEND_URL || 'http://localhost:3000';
const legacyStatic = ['/api', '/vendor', '/legacy', '/workers', '/voxel-characters.js', '/environment-reconstruction.js', '/beach-buggy.js', '/agent-terminal.js'];

export default defineConfig({
  root: __dirname,
  publicDir: false,
  plugins: [react()],
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: true
  },
  server: {
    port: 5173,
    proxy: {
      ...Object.fromEntries(legacyStatic.map(p => [p, backend])),
      '/ws': { target: backend.replace(/^http/, 'ws'), ws: true }
    }
  }
});
