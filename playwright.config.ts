// Partie 26 — Configuration des tests de bout en bout (Playwright) contre l'installation Docker locale
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/preparation.ts',
  timeout: 60_000,
  retries: 0,
  workers: 1, // une seule base PGlite : scénarios exécutés l'un après l'autre
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    acceptDownloads: true,
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
