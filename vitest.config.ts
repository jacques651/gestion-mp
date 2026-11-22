// Partie 1 — Vitest racine : résout les alias @domain/@backend/@frontend depuis tsconfig.json
import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ['shared/**/*.test.ts', 'backend/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
    passWithNoTests: true,
    // Timeouts augmentés pour les tests backend (démarrage du serveur Fastify + PGlite)
    hookTimeout: 60000,  // 60 secondes pour beforeAll/beforeEach
    testTimeout: 30000,  // 30 secondes par test
    // Exécution séquentielle pour éviter les conflits sur la base PGlite
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
  },
});