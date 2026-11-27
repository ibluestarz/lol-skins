import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { LEGAL_JIBBER_JABBER_NOTICE, RIOT_NOTICE, SOURCE_CREDITS } from '../../src/legal.ts';

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`home (${colorScheme})`, () => {
    test.use({ colorScheme });

    test('renders an English page with the product name', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('/');

      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page).toHaveTitle(/League of Skins/);
      await expect(page.getByRole('heading', { level: 1, name: 'League of Skins' })).toBeVisible();
      await expect(page.getByRole('main')).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('shows the Riot notices and source credits verbatim', async ({ page }) => {
      await page.goto('/');
      const footer = page.getByRole('contentinfo');
      for (const text of [RIOT_NOTICE, LEGAL_JIBBER_JABBER_NOTICE, SOURCE_CREDITS]) {
        await expect(footer.getByText(text, { exact: true })).toBeVisible();
      }
    });

    test('has no serious or critical accessibility violations', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const blocking = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
    });
  });
}

test('client routes fall back to the app shell', async ({ page }) => {
  // vite preview sert index.html pour les routes inconnues, comme `not_found_handling` en production.
  await page.goto('/select/lines');
  await expect(page.getByRole('heading', { level: 1, name: 'League of Skins' })).toBeVisible();
});
