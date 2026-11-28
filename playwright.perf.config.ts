import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

/**
 * T12 — Mesures de performance (`pnpm perf`), hors de `pnpm check` : elles sont lentes et dépendent de la
 * machine. Un seul worker, sans relance, sur le build de production (`vite preview`).
 * Desktop sans bridage ; mobile 360 avec un processeur ralenti 4× (mobile milieu de gamme, comme Lighthouse).
 */
export default defineConfig({
  testDir: './tests/perf',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off' },
  projects: [
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile-360',
      use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: 'pnpm build && pnpm preview',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
