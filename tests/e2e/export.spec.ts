// T16 — Export d'une tier list en image : dialogue, aperçu, PNG, PDF, copie, accessibilité ; glisser tactile (T15).
import { readFileSync } from 'node:fs';
import { axeBlocking, dialog, expect, openEditor, type Page, poolCards, rankFromPool, test, toast } from './support/index.ts';

/** PNG 1 × 1 servi avec CORS, comme Data Dragon (`Access-Control-Allow-Origin: *`) : le canvas reste exportable. */
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test.beforeEach(async ({ page }) => {
  await page.route('https://ddragon.leagueoflegends.com/cdn/img/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL, headers: { 'access-control-allow-origin': '*' } }),
  );
});

const exportButton = (page: Page) => page.getByRole('button', { name: 'Export', exact: true });

test.describe('Export (T16)', () => {
  test('nothing ranked yet: Export explains instead of opening', async ({ page }) => {
    await openEditor(page, '/edit/multi/Fizz+Swain');
    await expect(exportButton(page)).toHaveAttribute('aria-disabled', 'true');
    // Bouton focalisable et cliquable (aria-disabled) : il explique au lieu de rester muet. Playwright le juge inactif.
    await exportButton(page).click({ force: true });
    await expect(toast(page)).toContainText('Rank at least one card to export your tier list.');
    await expect(dialog(page)).toBeHidden();
  });

  test('Selected Champions: preview, PNG and PDF downloads, feedback, focus back on Export @smoke', async ({ page }, info) => {
    await openEditor(page, '/edit/multi/Fizz+Swain');
    await rankFromPool(page, 'S', 2);
    await rankFromPool(page, 'A', 1);
    await exportButton(page).click();
    await expect(dialog(page)).toHaveAccessibleName('Export tier list');
    await expect(dialog(page)).toContainText('3 ranked cards · Unranked cards are not included');
    await expect(dialog(page).getByRole('status')).toHaveText('Image ready.', { timeout: 20_000 });
    const preview = dialog(page).getByRole('img', { name: /^Preview of the exported image: SELECTED CHAMPIONS, Fizz · Swain$/ });
    await expect(preview).toBeVisible();
    expect(await preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(1000);

    if (info.project.name !== 'webkit-mobile') {
      const [png] = await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: 'Download PNG' }).click()]);
      expect(png.suggestedFilename()).toBe('league-of-skins-fizz-swain.png');
      expect(readFileSync(await png.path()).subarray(1, 4).toString()).toBe('PNG');
      await expect(toast(page)).toContainText('PNG downloaded.');

      const [pdf] = await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: 'Download PDF' }).click()]);
      expect(pdf.suggestedFilename()).toBe('league-of-skins-fizz-swain.pdf');
      expect(readFileSync(await pdf.path()).subarray(0, 8).toString()).toBe('%PDF-1.4');
      await expect(toast(page)).toContainText('PDF downloaded.');
    }

    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(exportButton(page)).toBeFocused();
  });

  test('a title edited by the player is the heading of the image (request of 29/11)', async ({ page }) => {
    await openEditor(page, '/edit/multi/Fizz+Swain');
    await rankFromPool(page, 'S', 1);
    const title = page.getByRole('textbox', { name: 'Tier list title' });
    await title.fill('My Fizz and Swain favourites');
    await title.blur();
    await exportButton(page).click();
    await expect(dialog(page).getByRole('status')).toHaveText('Image ready.', { timeout: 20_000 });
    await expect(dialog(page).getByRole('img', { name: 'Preview of the exported image: My Fizz and Swain favourites, Selected Champions · Fizz · Swain' })).toBeVisible();
    if (test.info().project.name === 'webkit-mobile') return;
    const [png] = await Promise.all([page.waitForEvent('download'), dialog(page).getByRole('button', { name: 'Download PNG' }).click()]);
    expect(png.suggestedFilename()).toBe('league-of-skins-my-fizz-and-swain-favourites.png');
  });

  test('Copy image puts a PNG on the clipboard', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'desktop-1440', 'clipboard permissions: Chromium desktop');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openEditor(page, '/edit/single/Fizz');
    await rankFromPool(page, 'S', 1);
    await exportButton(page).click();
    await expect(dialog(page).getByRole('status')).toHaveText('Image ready.', { timeout: 20_000 });
    await dialog(page).getByRole('button', { name: 'Copy image' }).click();
    await expect(toast(page)).toContainText('Image copied.');
    const types = await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((item) => [...item.types]));
    expect(types).toContain('image/png');
  });

  test('on a phone the export sheet fits the screen, shows the whole image and locks the page behind @smoke', async ({ page }, info) => {
    test.skip(!info.project.name.includes('mobile'), 'phone layout');
    await openEditor(page, '/edit/lines/project+spirit-blossom+world-champions');
    await rankFromPool(page, 'A', 1);
    await rankFromPool(page, 'B', 2);
    await exportButton(page).click();
    await expect(dialog(page).getByRole('status')).toHaveText('Image ready.', { timeout: 20_000 });
    const m = await page.evaluate(() => {
      const d = document.querySelector('dialog[open]') as HTMLDialogElement;
      const box = (el: Element | null) => el?.getBoundingClientRect() ?? new DOMRect();
      const frame = box(d.querySelector('.los-export-preview'));
      const img = box(d.querySelector('.los-export-preview img'));
      return {
        vw: innerWidth,
        dialog: box(d).width,
        overflowX: d.scrollWidth - d.clientWidth,
        imgInside: img.left >= frame.left - 1 && img.right <= frame.right + 1 && img.bottom <= frame.bottom + 1,
        buttonsInside: [...d.querySelectorAll('.los-actions .los-btn')].every((b) => box(b).right <= innerWidth),
        pageLocked: getComputedStyle(document.documentElement).overflow === 'hidden',
      };
    });
    expect(m.dialog).toBeLessThanOrEqual(m.vw);
    expect(m.overflowX).toBe(0);
    expect(m).toMatchObject({ imgInside: true, buttonsInside: true, pageLocked: true });
  });

  test('the export dialog passes axe in both themes', async ({ page }) => {
    for (const theme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await openEditor(page, '/edit/single/Fizz');
      if ((await page.locator('.los-tier [data-card-key]').count()) === 0) await rankFromPool(page, 'S', 1);
      await exportButton(page).click();
      await expect(dialog(page).getByRole('status')).toHaveText('Image ready.', { timeout: 20_000 });
      expect(await axeBlocking(page)).toEqual([]);
      await page.keyboard.press('Escape');
    }
  });
});

test.describe('touch drag on iPhone (T15)', () => {
  test('cards cannot be text-selected, so a long press starts the drag instead of the iOS selection menu', async ({ page }) => {
    await openEditor(page, '/edit/single/Fizz');
    const style = await poolCards(page)
      .first()
      .evaluate((el) => {
        const card = el.closest('.los-card') ?? el;
        const s = getComputedStyle(card);
        return { userSelect: s.userSelect || s.getPropertyValue('-webkit-user-select'), name: getComputedStyle(card.querySelector('.los-card-name') ?? card).userSelect };
      });
    expect(style.userSelect).toBe('none');
    expect(style.name).toBe('none');
  });
});
