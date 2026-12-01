// Les callbacks de page.evaluate s'exécutent dans le navigateur.
/// <reference lib="dom" />
import { expect, test, THEME_KEY as STORAGE_KEY } from './support/index.ts';

test.describe('theme', () => {
  test.describe('follows the system when nothing is stored', () => {
    for (const [scheme, theme, label] of [
      ['light', 'light', 'Switch to dark mode'],
      ['dark', 'dark', 'Switch to light mode'],
    ] as const) {
      test(`${scheme} system → ${theme} theme`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.getByRole('button', { name: label })).toBeVisible();
        await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', theme === 'dark' ? '#0A1428' : '#F7F5F0');
      });
    }
  });

  test('one click switches, persists, keeps focus and scroll, and gives feedback @smoke', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Switch to dark mode' });
    // L'arrivée des polices recale le texte de 2 px, sans lien avec le thème : on mesure le défilement après.
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await toggle.focus();
    await page.evaluate(() => { window.scrollTo(0, 120); });
    const scrollBefore = await page.evaluate(() => window.scrollY);

    await page.keyboard.press('Enter');

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('dark');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0A1428');
    // Prototype : le changement est annoncé (région invisible), sans toast.
    await expect(page.locator('.los-sr[aria-live]')).toHaveText('Switched to dark mode.');

    // Retour en clair à la souris.
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe('light');
  });

  test('the stored choice beats the system and survives a reload of an editor page without a flash', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Relève le thème au moment où <body> apparaît, avant tout CSS ou JS de l'application.
    await page.addInitScript(() => {
      const w = window as unknown as { __themeAtBody?: string | null };
      new MutationObserver((_, observer) => {
        if ((document.body as HTMLElement | null) !== null) {
          w.__themeAtBody = document.documentElement.getAttribute('data-theme');
          observer.disconnect();
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/edit/best');
    await page.reload();

    expect(await page.evaluate(() => (window as unknown as { __themeAtBody?: string | null }).__themeAtBody)).toBe('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
  });

  test('the toggle is on every page and stays 44 × 44', async ({ page }) => {
    for (const path of ['/', '/select/rarity', '/edit/full', '/nope']) {
      await page.goto(path);
      const box = await page.getByRole('button', { name: /^Switch to (dark|light) mode$/ }).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('an invalid stored value falls back to the system', async ({ page }) => {
    await page.addInitScript((key) => { localStorage.setItem(key, 'purple'); }, STORAGE_KEY);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('another tab switching the theme updates this one', async ({ context }) => {
    const a = await context.newPage();
    const b = await context.newPage();
    await a.emulateMedia({ colorScheme: 'dark' });
    await b.emulateMedia({ colorScheme: 'dark' });
    await a.goto('/');
    await b.goto('/select/lines');
    await a.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(b.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(b.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible();
  });
});
