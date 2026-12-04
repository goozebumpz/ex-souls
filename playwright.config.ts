import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

/**
 * E2E критического пути (T-804) в настоящем Chrome. Свой сервер (порт 8788) с новой временной
 * базой на каждый прогон и свой клиент (5175) — `pnpm dev` и база разработки не затрагиваются.
 * Браузер — установленный Chrome (`channel: 'chrome'`), без скачивания браузеров Playwright.
 */
const SERVER_PORT = 8788;
const CLIENT_PORT = 5175;
const DB_PATH = join(tmpdir(), `ex-souls-e2e-${Date.now()}.sqlite`);

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${CLIENT_PORT}`,
    channel: 'chrome',
    headless: true,
    viewport: { width: 960, height: 540 },
  },
  webServer: [
    {
      command: 'pnpm --filter @ex-souls/server exec tsx src/main.ts',
      url: `http://127.0.0.1:${SERVER_PORT}/api/health`,
      env: { PORT: String(SERVER_PORT), DB_PATH, EX_SOULS_DEV: '1' },
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `pnpm --filter @ex-souls/client exec vite --port ${CLIENT_PORT} --strictPort`,
      url: `http://localhost:${CLIENT_PORT}`,
      env: { API_TARGET: `http://127.0.0.1:${SERVER_PORT}` },
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
