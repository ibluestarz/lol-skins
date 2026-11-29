// T15 — Page About : contenu, mentions exactes, contact (réseaux, sans e-mail), accès depuis le pied de page, axe.
import { CONTACT_HANDLE, SOCIAL_LINKS } from '../../src/contact.ts';
import { LEGAL_JIBBER_JABBER_NOTICE, RIOT_NOTICE, SOURCE_CREDITS } from '../../src/legal.ts';
import { axeBlocking, expect, test } from './support/index.ts';

test.describe('About', () => {
  test('the footer links to About on every page; the page explains, credits and shows the notices verbatim @smoke', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('contentinfo').getByRole('link', { name: 'About League of Skins' }).click();
    await expect(page).toHaveURL('/about');
    await expect(page).toHaveTitle('About — League of Skins');
    await expect(page.getByRole('heading', { level: 1, name: 'About League of Skins' })).toBeVisible();
    // Fil de la barre, comme les modes.
    await expect(page.getByRole('banner')).toContainText('About');
    const main = page.getByRole('main');
    for (const heading of ['Free, with no account', 'Data and artwork', 'Legal', 'Contact']) {
      await expect(main.getByRole('heading', { level: 2, name: heading })).toBeVisible();
    }
    for (const text of [RIOT_NOTICE, LEGAL_JIBBER_JABBER_NOTICE, SOURCE_CREDITS]) {
      await expect(main.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(main).toContainText(/Catalog: patch \d+\.\d+\.\d+, \d+ skins and \d+ champions, updated/);
    await page.getByRole('link', { name: 'All tier lists' }).click();
    await expect(page).toHaveURL('/');
  });

  test('contact: X, GitHub and TikTok as ibluestarz, opened safely in a new tab, and no e-mail address', async ({ page }) => {
    await page.goto('/about');
    const contact = page.getByRole('region', { name: 'Contact' });
    const links = contact.getByRole('link');
    await expect(links).toHaveCount(3);
    for (const [i, s] of SOCIAL_LINKS.entries()) {
      const link = links.nth(i);
      await expect(link).toHaveAccessibleName(`${CONTACT_HANDLE} on ${s.network} (opens in a new tab)`);
      await expect(link).toHaveAttribute('href', s.href);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      const box = await link.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    expect(SOCIAL_LINKS.map((s) => s.href)).toEqual(['https://x.com/ibluestarz', 'https://github.com/ibluestarz', 'https://www.tiktok.com/@ibluestarz']);
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/@[a-z0-9-]+\.[a-z]{2,}/i);
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`passes axe (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/about');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await axeBlocking(page)).toEqual([]);
    });
  }

  test('no horizontal scroll at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
});
