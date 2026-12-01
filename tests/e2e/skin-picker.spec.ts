// T10 (E1) — Sélecteur du meilleur skin (mode Best) : choisir l'illustration sans jamais changer la place.
// Les callbacks de page.evaluate s'exécutent dans le navigateur.
/// <reference lib="dom" />
import { axeBlocking, cardOf, expect, keysIn, openEditor, type Page, test, tierCards, tierList } from './support/index.ts';

const SWAIN = 50;
const FIZZ = 105;

const picker = (page: Page) => page.getByRole('dialog', { name: /^Choose a skin for / });
const options = (page: Page) => picker(page).getByRole('list', { name: / skins$/ }).getByRole('button');

/** Mode Best, réserve filtrée sur `search` (la réserve affiche 48 cartes à la fois). */
async function openBest(page: Page, search?: string) {
  await page.goto('/edit/best');
  await expect(page.locator('[data-card-key]').first()).toBeVisible();
  if (search) await filterPool(page, search);
}

async function filterPool(page: Page, search: string) {
  await page.locator('#pool-search').fill(search);
  await expect(page.getByRole('list', { name: /^Unranked/ }).getByRole('button')).toHaveCount(1);
}

/** Classe un champion par « Move <champ> to… », depuis le pied du sélecteur (dernière place du rang). */
async function rankViaPicker(page: Page, key: number, tier: string) {
  await cardOf(page, key).click();
  await expect(picker(page)).toBeVisible();
  await picker(page).getByRole('button', { name: /^Move .+ to…$/ }).click();
  const move = page.getByRole('dialog', { name: /^Move / });
  await expect(move).toBeVisible();
  await move.getByRole('button', { name: new RegExp(`^${tier} \\d+ cards?$`) }).click();
  await move.getByRole('button', { name: 'Move here' }).click();
  await expect(move).toBeHidden();
  await expect(cardOf(page, key)).toBeFocused();
}

test.describe('E1 — skin picker', () => {
  test('Swain in S position 1: choosing Crystal Rose keeps S position 1 and a single Swain card; Undo restores the base', async ({ page }) => {
    await openBest(page, 'Swain');
    await rankViaPicker(page, SWAIN, 'S');
    await filterPool(page, 'Fizz');
    await rankViaPicker(page, FIZZ, 'S');
    expect(await keysIn(tierCards(page, 'S'))).toEqual([SWAIN, FIZZ]);

    await cardOf(page, SWAIN).click();
    await expect(picker(page)).toBeVisible();
    await expect(picker(page)).toContainText('11 skins, base skin first · Current: Base skin');
    await expect(picker(page)).toContainText('In tier S · changing the skin keeps its place.');
    await picker(page).getByRole('button', { name: /^Crystal Rose Swain/ }).click();

    await expect(picker(page)).toBeHidden();
    const swain = cardOf(page, SWAIN);
    await expect(swain).toBeFocused();
    await expect(swain).toHaveAccessibleName('Swain, Crystal Rose Swain, Epic, tier S, position 1 of 2');
    await expect(cardOf(page, SWAIN)).toHaveCount(1);
    expect(await keysIn(tierCards(page, 'S'))).toEqual([SWAIN, FIZZ]);
    await expect(page.locator('.los-toast').filter({ hasText: 'Swain now shows' })).toContainText(
      'Swain now shows Crystal Rose Swain. Position unchanged: S, 1 of 2.',
    );

    // Rouvert : le choix actuel est marqué, et rechoisir la même chose ne change rien.
    await swain.click();
    await expect(picker(page).getByRole('button', { name: /^Crystal Rose Swain/ })).toHaveAttribute('aria-current', 'true');
    await expect(picker(page).locator('[aria-pressed]')).toHaveCount(0);
    await expect(picker(page).getByRole('button', { name: /^Crystal Rose Swain/ })).toBeFocused();
    await expect(picker(page).getByRole('button', { name: /^Crystal Rose Swain/ })).toHaveAccessibleName(/Current choice$/);
    await page.keyboard.press('Escape');
    await expect(picker(page)).toBeHidden();

    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(swain).toHaveAccessibleName('Swain, Base skin, tier S, position 1 of 2');
    await expect(swain).toBeFocused();
    expect(await keysIn(tierCards(page, 'S'))).toEqual([SWAIN, FIZZ]);
  });

  test('Fizz never changed, dragged straight to A, shows its base skin', async ({ page, isMobile }) => {
    // Rangs et réserve visibles ensemble : pas de défilement automatique pendant le glisser.
    await page.setViewportSize({ width: isMobile ? 360 : 1440, height: 1600 });
    await openBest(page, 'Fizz');
    const from = await cardOf(page, FIZZ).boundingBox();
    const to = await tierList(page, 'A').boundingBox();
    if (!from || !to) throw new Error('no box');
    if (isMobile) {
      const cdp = await page.context().newCDPSession(page);
      const at = (x: number, y: number) => [{ x: Math.round(x), y: Math.round(y) }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from.x + 30, from.y + 40) });
      await page.waitForTimeout(650);
      for (let i = 1; i <= 14; i++) {
        const x = from.x + 30 + ((to.x + 40 - (from.x + 30)) * i) / 14;
        const y = from.y + 40 + ((to.y + to.height / 2 - (from.y + 40)) * i) / 14;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x, y) });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(from.x + 40, from.y + 50);
      await page.mouse.down();
      await page.mouse.move(from.x + 52, from.y + 50, { steps: 2 });
      await page.mouse.move(to.x + 40, to.y + to.height / 2, { steps: 15 });
      await page.mouse.up();
    }
    expect(await keysIn(tierCards(page, 'A'))).toEqual([FIZZ]);
    await expect(cardOf(page, FIZZ)).toHaveAccessibleName('Fizz, Base skin, tier A, position 1 of 1');
    await expect(picker(page)).toBeHidden();
  });

  test('Escape closes the picker and returns focus to the card', async ({ page }) => {
    await openBest(page, 'Swain');
    const card = cardOf(page, SWAIN);
    await card.focus();
    await page.keyboard.press('Enter');
    await expect(picker(page)).toBeVisible();
    // Focus initial sur le choix actuel (la base).
    await expect(options(page).first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(picker(page)).toBeHidden();
    await expect(card).toBeFocused();
    await expect(card).toHaveAccessibleName('Swain, Base skin, Unranked');
  });

  test('base first, then skins by num; the current choice has a check; one tab stop with arrow keys', async ({ page, isMobile }) => {
    await openBest(page, 'Swain');
    await cardOf(page, SWAIN).click();
    const names = await options(page).evaluateAll((els) => els.map((e) => e.querySelector('.los-pick-name')?.textContent));
    expect(names).toEqual([
      'Swain — Base skin',
      'Northern Front Swain',
      'Bilgewater Swain',
      'Tyrant Swain',
      'Dragon Master Swain',
      'Hextech Swain',
      'Crystal Rose Swain',
      'Winterblessed Swain',
      'Chosen of the Wolf Swain',
      'Prestige Chosen of the Wolf Swain',
      'Fried Chicken King Swain',
    ]);
    // Rareté en gemme et en texte (Rare et Standard n'ont que le texte).
    await expect(options(page).nth(1)).toHaveAccessibleName('Northern Front Swain Standard');
    await expect(options(page).nth(5)).toHaveAccessibleName('Hextech Swain Mythic');
    await expect(options(page).first()).toHaveAttribute('aria-current', 'true');
    await expect(options(page).first().locator('.los-pick-check')).toBeVisible();
    await expect(picker(page).locator('[aria-current]')).toHaveCount(1);
    expect(await options(page).evaluateAll((els) => els.filter((e) => e.getAttribute('tabindex') === '0').length)).toBe(1);

    await page.keyboard.press('ArrowRight');
    await expect(options(page).nth(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(options(page).last()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(options(page).first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(options(page).nth(2)).toBeFocused();

    if (!isMobile) {
      // Aperçu : suit le focus, puis le survol.
      const preview = picker(page).locator('.los-preview-name');
      await expect(preview).toHaveText('Bilgewater Swain');
      await picker(page).getByRole('button', { name: /^Hextech Swain/ }).hover();
      await expect(preview).toHaveText('Hextech Swain');
      await expect(picker(page).locator('.los-preview-meta')).toContainText('Hextech');
    }
  });

  test('layout: 1120 px gallery with a preview and two columns on desktop, bottom sheet with two columns and no preview on mobile', async ({ page, isMobile }) => {
    await openBest(page, 'Swain');
    await cardOf(page, SWAIN).click();
    await expect(picker(page)).toBeVisible();
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
    const box = await picker(page).boundingBox();
    if (!box) throw new Error('no box');
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('no viewport');
    const columns = new Set(await options(page).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)))).size;
    const art = await options(page).first().locator('.los-pick-art').boundingBox();
    if (!art) throw new Error('no art');
    // Splash entier : ratio 1215/717.
    expect(Math.abs(art.width / art.height - 1215 / 717)).toBeLessThan(0.02);
    if (isMobile) {
      expect(Math.round(box.width)).toBe(360);
      expect(Math.round(box.y + box.height)).toBe(viewport.height);
      expect(columns).toBe(2);
      await expect(picker(page).locator('.los-preview')).toBeHidden();
    } else {
      expect(Math.round(box.width)).toBe(1120);
      expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(1);
      expect(columns).toBe(2);
      await expect(picker(page).locator('.los-preview')).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });

  test('Move <champion> to… hands over to Move to…, then focus returns to the card', async ({ page }) => {
    await openBest(page, 'Swain');
    await rankViaPicker(page, SWAIN, 'B');
    expect(await keysIn(tierCards(page, 'B'))).toEqual([SWAIN]);
    await expect(picker(page)).toBeHidden();
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`axe: picker open, ${theme} theme`, async ({ page }) => {
      await page.addInitScript((t) => {
        localStorage.setItem('league-of-skins:theme', t);
      }, theme);
      await openBest(page, 'Swain');
      await cardOf(page, SWAIN).click();
      await expect(picker(page)).toBeVisible();
      await picker(page).getByRole('button', { name: /^Crystal Rose Swain/ }).hover();
      expect(await axeBlocking(page)).toEqual([]);
    });
  }
});

test.describe('gallery on a phone (iPhone report of 01/12)', () => {
  test('Annie: the first skin is visible on screen, the grid scrolls to the last one, and it can be chosen @smoke', async ({ page }, info) => {
    test.skip(!info.project.name.includes('mobile'), 'phone layout');
    await openEditor(page, '/edit/best');
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('annie');
    const annie = page.locator('[data-card-key="1"]');
    await annie.click();
    const gallery = page.getByRole('dialog', { name: /^Choose a skin for Annie/ });
    await expect(gallery).toBeVisible();
    const grid = gallery.locator('.los-gal-grid');
    const picks = grid.locator('.los-pick');
    const count = await picks.count();
    expect(count).toBeGreaterThan(10);

    // Géométrie réelle, pas seulement le HTML : la grille a une hauteur, et la première carte y est visible à l'écran.
    const geo = await gallery.evaluate((d) => {
      const box = (sel: string) => (d.querySelector(sel) as HTMLElement).getBoundingClientRect();
      const g = box('.los-gal-grid');
      const first = box('.los-gal-grid .los-pick');
      const head = box('.los-gal-head');
      const foot = box('.los-pop-foot');
      return { grid: g.height, gap: foot.top - head.bottom, firstTop: first.top, firstBottom: first.bottom, gridTop: g.top, gridBottom: g.bottom, vh: innerHeight };
    });
    expect(geo.grid).toBeGreaterThan(200);
    expect(geo.grid).toBeGreaterThanOrEqual(geo.gap - 1);
    expect(geo.firstTop).toBeGreaterThanOrEqual(geo.gridTop - 1);
    expect(geo.firstBottom).toBeLessThanOrEqual(Math.min(geo.gridBottom, geo.vh) + 1);
    await expect(picks.first()).toBeInViewport();

    // Défilement jusqu'à la dernière, puis choix au toucher.
    await grid.evaluate((g) => {
      g.scrollTop = g.scrollHeight;
    });
    const last = picks.nth(count - 1);
    await expect(last).toBeInViewport();
    const name = (await last.locator('.los-pick-name').textContent())?.trim() ?? '';
    await last.click();
    await expect(gallery).toBeHidden();
    await expect(annie).toHaveAccessibleName(new RegExp(`^Annie, ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  });
});
