// Partie 20.1 — Configuration Vite (React + alias + proxy dev + build servi par le backend)
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
// Version affichée dans l'application (package.json racine)
const version = JSON.parse(fs.readFileSync(path.resolve(ici, '../package.json'), 'utf8')).version as string;

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: {
      '@domain': path.resolve(ici, '../shared/domain'),
      '@frontend': path.resolve(ici, 'src'),
    },
  },
  // En dev : les appels /api sont relayés au backend Fastify
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3001' },
  },
  // En production : fichiers statiques générés dans backend/public, servis par Fastify
  // (le frontend appelle l'API en chemin relatif /api, donc même origine)
  build: {
    outDir: path.resolve(ici, '../backend/public'),
    emptyOutDir: true,
  },
});
