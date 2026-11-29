import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const isCI = Boolean(process.env.CI);
/** T14 : parcours @smoke contre un site déjà servi (staging local `wrangler dev`, production), sans serveur local. */
const remote = process.env.E2E_BASE_URL;

/**
 * Les E2E visent le build de production (`vite preview`), pas le serveur de dev :
 * c'est ce qui sera servi par Cloudflare.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  ...(isCI ? { workers: 2 } : {}),
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  // Régression visuelle (T13, visual.spec.ts) : références Linux, versionnées. Tolérance faible pour l'anticrénelage
  // du texte d'une machine à l'autre ; un écart de mise en page dépasse largement 1 % des pixels.
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}-{projectName}-{platform}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.2 } },
  use: {
    baseURL: remote ?? `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-1440',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile-360',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 800 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
    // T13 : moteur de Safari (WebKit) sur un iPhone 13, parcours essentiels seulement (`@smoke`). Il ne remplace
    // pas un vrai iPhone (recette manuelle, docs/recette.md §2), mais attrape tôt un écart propre à WebKit.
    {
      name: 'webkit-mobile',
      grep: /@smoke/,
      use: { ...devices['iPhone 13'] },
    },
  ],
  ...(remote
    ? {}
    : {
        webServer: {
          command: 'pnpm build && pnpm preview',
          url: `http://localhost:${PORT}`,
          reuseExistingServer: !isCI,
          timeout: 120_000,
        },
      }),
});
