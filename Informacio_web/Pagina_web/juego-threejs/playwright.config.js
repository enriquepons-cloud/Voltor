import { defineConfig } from '@playwright/test';

// Puerto del servidor del juego durante las pruebas. Cámbialo con TEST_PORT si el 5173 está ocupado.
const gamePort = Number(process.env.TEST_PORT || 5173);

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.browser.js',
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: `http://127.0.0.1:${gamePort}`,
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'npm start', env: { PORT: String(gamePort) }, url: `http://127.0.0.1:${gamePort}`, reuseExistingServer: !process.env.CI },
});
