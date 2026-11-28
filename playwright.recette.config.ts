import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

/**
 * T13 — Comparaison avec la maquette (`pnpm recette:visual`) : hors `pnpm check`, car elle charge les vraies
 * illustrations Data Dragon (réseau) et ne juge rien seule. Elle produit les planches que l'on relit vue par vue.
 */
export default defineConfig({
  testDir: './tests/recette',
  fullyParallel: true,
  retries: 0,
  timeout: 120_000,
  reporter: [['list']],
  use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORT}`, trace: 'off' },
  webServer: {
    command: 'pnpm build && pnpm preview',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
