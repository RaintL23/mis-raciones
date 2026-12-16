import { defineConfig, devices } from '@playwright/test';

const phone = devices['Pixel 7'];
export default defineConfig({
  testDir: 'tests/e2e',
  use: { locale: 'es-ES' },
  projects: [
    { name: 'local', testMatch: 'app.spec.ts', use: { ...phone, baseURL: 'http://localhost:4173' } },
    // con cuentas: la API de Supabase se simula dentro de la prueba
    { name: 'cuentas', testMatch: 'cloud.spec.ts', use: { ...phone, baseURL: 'http://localhost:4174', serviceWorkers: 'block' } },
    { name: 'actualizar', testMatch: 'update.spec.ts', use: { ...phone, baseURL: 'http://localhost:4175' } },
  ],
  webServer: { command: 'node tests/e2e/serve.mjs', url: 'http://localhost:4175', timeout: 120_000 },
});
