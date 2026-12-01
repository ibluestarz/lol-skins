// T08 (E5) — Tableau, édition des rangs et trois modes de déplacement (souris, tactile, clavier).
// Les callbacks de page.evaluate s'exécutent dans le navigateur.
/// <reference lib="dom" />
import {
  axeBlocking,
  dialog,
  expect,
  keyOf,
  keysIn,
  type Locator,
  moveWithDialog,
  openEditor,
  type Page,
  poolCards,
  rankFromPool,
  test,
  tierCards,
  tierList,
  unranked,
} from './support/index.ts';
import { catalogTotals } from './support/catalog.ts';

/** Totaux du catalogue servi (figé par défaut, réel avec E2E_CATALOG=live) : jamais en dur (T14). */
const TOTAL = catalogTotals();

/**
 * Soulève une carte au clavier une fois la page immobile : le déplacement précédent fait défiler la page en
 * douceur jusqu'à la carte (focusCard), et dnd-kit mesure les rangs au moment où Espace soulève la carte.
 * Sous charge (CI), un défilement encore en cours faussait ces mesures : ArrowDown ne trouvait plus le rang suivant.
 * La carte est d'abord centrée : collée au bord de l'écran, ArrowDown ferait défiler la page avant de la
 * déplacer (comportement normal du capteur clavier de dnd-kit quand la cible n'est pas visible).
 */
async function liftWithKeyboard(page: Page, card: Locator) {
  await card.evaluate((el) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  await card.focus();
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const y = window.scrollY;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve(window.scrollY === y);
          });
        });
      }),
  );
  await page.keyboard.press('Space');
}

/** Relève si un glisser a démarré à un moment quelconque (l'éditeur porte data-dragging pendant un glisser). */
async function watchDrag(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __dragged: boolean };
    w.__dragged = false;
    const editor = document.querySelector('.los-ed');
    if (!editor) throw new Error('no editor');
    new MutationObserver(() => {
      if (editor.hasAttribute('data-dragging')) w.__dragged = true;
    }).observe(editor, { attributes: true, attributeFilter: ['data-dragging'] });
  });
  return () => page.evaluate(() => (window as unknown as { __dragged: boolean }).__dragged);
}

test.describe('editor (T08)', () => {
  test('renders the board, the pool and passes axe in both themes', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openEditor(page);
    await expect(page).toHaveTitle('Full Collection — League of Skins');
    await expect(page.getByRole('heading', { level: 1, name: 'My Full Collection' })).toBeAttached();
    await expect(page.getByRole('textbox', { name: 'Tier list title' })).toHaveValue('My Full Collection');
    for (const label of ['S', 'A', 'B', 'C', 'D']) await expect(page.getByRole('heading', { level: 2, name: `Tier ${label}` })).toBeVisible();
    await expect(unranked(page)).toHaveText(`${TOTAL.skins} cards`);
    await expect(poolCards(page)).toHaveCount(48);
    // Nom accessible : nom, rareté s'il y en a une, place.
    await expect(poolCards(page).first()).toHaveAccessibleName(/^Aatrox, Base skin, Unranked$/);
    await rankFromPool(page, 'S', 2);
    expect(await axeBlocking(page)).toEqual([]);
    await page.getByRole('button', { name: /^Switch to (dark|light) mode$/ }).click();
    expect(await axeBlocking(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('Show more reveals the next 48 pool cards', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: /^Show more/ }).click();
    await expect(poolCards(page)).toHaveCount(96);
  });

  test('a catalog failure shows a clear error, and Retry recovers', async ({ page }) => {
    let fail = true;
    await page.route('**/catalog/current.json', (route) => (fail ? route.fulfill({ status: 503, body: '' }) : route.continue()));
    await page.goto('/edit/full');
    await expect(page.getByRole('heading', { level: 1, name: 'Catalog unavailable' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Your drafts are safe on this device');
    fail = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(poolCards(page).first()).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'My Full Collection' })).toBeAttached();
  });

  test('best mode: one card per champion with its base skin', async ({ page }) => {
    await openEditor(page, '/edit/best');
    await expect(unranked(page)).toHaveText(`${TOTAL.champions} cards`);
    await expect(poolCards(page).first()).toHaveAccessibleName('Aatrox, Base skin, Unranked');
  });
});

test.describe('mouse', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse only');
  // Assez haut pour voir à la fois les rangs et le début de la réserve (le défilement automatique a son propre test).
  test.use({ viewport: { width: 1440, height: 1500 } });

  test('a click without moving opens Move to…; Escape closes it and returns focus to the card', async ({ page }) => {
    await openEditor(page);
    const card = poolCards(page).first();
    const box = await card.boundingBox();
    if (!box) throw new Error('no box');
    await page.mouse.move(box.x + 40, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 43, box.y + 52); // < 6 px : reste un clic
    await page.mouse.up();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page)).toHaveAccessibleName('Move Aatrox (base skin)');
    await expect(dialog(page).getByRole('button', { name: /^S 0 cards$/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(card).toBeFocused();
  });

  test('dragging 10 px starts a drag with a ghost slot; the drop lands at the ghost and bounces', async ({ page }) => {
    await openEditor(page);
    const [a, b] = await rankFromPool(page, 'S', 2);
    const card = poolCards(page).first();
    const key = await keyOf(card);
    const from = await card.boundingBox();
    const over = await tierCards(page, 'S').nth(1).boundingBox();
    if (!from || !over) throw new Error('no box');

    await page.mouse.move(from.x + 40, from.y + 50);
    await page.mouse.down();
    await page.mouse.move(from.x + 50, from.y + 50, { steps: 2 });
    await expect(page.locator('.los-card.is-overlay')).toBeVisible();
    // Sur la gauche de la 2e carte de S : le fantôme s'insère entre a et b.
    await page.mouse.move(over.x + 12, over.y + over.height / 2, { steps: 15 });
    await expect(tierList(page, 'S').locator('.los-card.is-ghost')).toHaveCount(1);
    await expect(tierList(page, 'S').locator('.los-card.is-ghost')).toHaveCSS('width', '96px');
    await page.mouse.up();

    // Rebond cyan sur la carte déposée, une fois la carte flottante revenue à sa place.
    await expect(page.locator('.los-card.is-dropped').locator(`[data-card-key="${key}"]`)).toHaveCount(1);
    await expect(page.locator('.los-card.is-overlay')).toHaveCount(0);
    expect(await keysIn(tierCards(page, 'S'))).toEqual([a, key, b]);
    // Le clic qui suit le dépôt n'ouvre pas le dialogue.
    await expect(dialog(page)).toBeHidden();
  });

  test('reorders inside a tier and drops back into the pool', async ({ page }) => {
    await openEditor(page);
    const [a, b, c] = await rankFromPool(page, 'S', 3);
    const first = await tierCards(page, 'S').first().boundingBox();
    const last = await tierCards(page, 'S').nth(2).boundingBox();
    if (!first || !last) throw new Error('no box');
    await page.mouse.move(first.x + 40, first.y + 50);
    await page.mouse.down();
    await page.mouse.move(first.x + 52, first.y + 50, { steps: 2 });
    await page.mouse.move(last.x + last.width / 2 + 5, last.y + last.height / 2, { steps: 15 });
    await page.mouse.up();
    expect(await keysIn(tierCards(page, 'S'))).toEqual([b, c, a]);

    // Vers la réserve : la carte retourne en Unranked.
    const src = await tierCards(page, 'S').first().boundingBox();
    const pool = await page.getByRole('list', { name: /^Unranked/ }).boundingBox();
    if (!src || !pool) throw new Error('no box');
    await page.mouse.move(src.x + 40, src.y + 50);
    await page.mouse.down();
    await page.mouse.move(src.x + 52, src.y + 50, { steps: 2 });
    await page.mouse.move(pool.x + pool.width / 2, pool.y + 60, { steps: 20 });
    await expect(page.locator('.los-pool.is-drop-pool')).toHaveCount(1);
    await page.mouse.up();
    expect(await keysIn(tierCards(page, 'S'))).toEqual([c, a]);
    await expect(unranked(page)).toHaveText(`${TOTAL.skins - 2} cards`);
  });
});

test.describe('auto-scroll', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse only');

  test('dragging near the top edge scrolls the page up to the tiers', async ({ page }) => {
    await openEditor(page);
    const card = poolCards(page).nth(2);
    await card.scrollIntoViewIfNeeded();
    const key = await keyOf(card);
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(200);
    const box = await card.boundingBox();
    if (!box) throw new Error('no box');
    await page.mouse.move(box.x + 40, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 52, box.y + 50, { steps: 2 });
    await page.mouse.move(box.x + 60, 20, { steps: 12 });
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBe(0);
    const s = await tierList(page, 'S').boundingBox();
    if (!s) throw new Error('no box');
    await page.mouse.move(s.x + 60, s.y + s.height / 2, { steps: 10 });
    await page.mouse.up();
    expect(await keysIn(tierCards(page, 'S'))).toEqual([key]);
  });

  // Retour du 01/12 : la page se décalait sous le pointeur immobile, la carte allait et venait entre deux rangs jusqu'à
  // l'erreur React 185, et l'éditeur se fermait (« The tier list could not open »).
  test('scrolling past the tiers while holding a card never closes the editor', async ({ page }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1900, height: 900 });
    await page.goto('/edit/single/Swain');
    for (const [x, y] of [[458, 93], [313, 50], [452, 44], [649, 80], [541, 64], [358, 100], [700, 72], [400, 88]] as const) {
      const card = poolCards(page).first();
      await card.evaluate((el) => {
        el.scrollIntoView({ block: 'end', behavior: 'instant' });
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      });
      const box = await card.boundingBox();
      if (!box) throw new Error('no box');
      await page.mouse.move(box.x + 40, box.y + 50);
      await page.mouse.down();
      await page.mouse.move(x, y, { steps: 12 });
      await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBeLessThan(5);
      await page.mouse.up();
      await expect(page.locator('.los-ed[data-dragging]')).toHaveCount(0);
      await expect(page.getByText('Something went wrong')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });

  // Le minuteur de défilement de dnd-kit survivait à l'éditeur (patches/@dnd-kit__utilities) : la page continuait de
  // défiler seule jusqu'au rechargement, après l'erreur ci-dessus comme après un retour en arrière pendant un glisser.
  test('leaving the editor while a drag scrolls the page stops the scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 500 });
    await page.goto('/');
    await page.locator('a[href="/edit/full"]').first().click();
    const card = poolCards(page).nth(2);
    await card.scrollIntoViewIfNeeded();
    const box = await card.boundingBox();
    if (!box) throw new Error('no box');
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.move(box.x + 40, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, 60, { steps: 12 });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before);
    // Le défilement doit être en cours au moment du départ : on part avant d'atteindre le haut de la page.
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await page.evaluate(() => {
      window.history.back();
    });
    await expect(page.getByRole('heading', { level: 1, name: 'Choose a tier list' })).toBeVisible();
    await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    });
    const bottom = await page.evaluate(() => window.scrollY);
    expect(bottom).toBeGreaterThan(50);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.scrollY)).toBe(bottom);
    await page.mouse.up();
  });
});

test.describe('touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch only');

  test('scrolling the page over cards never starts a drag', async ({ page }) => {
    await openEditor(page);
    const dragged = await watchDrag(page);
    const card = poolCards(page).nth(4);
    await card.scrollIntoViewIfNeeded();
    const box = await card.boundingBox();
    if (!box) throw new Error('no box');
    const before = await page.evaluate(() => window.scrollY);
    // Balayage tactile réel (touchstart → touchmove → touchend) qui démarre sur une carte. Le doigt reste d'abord posé
    // 250 ms, comme souvent avant de balayer : avant le 29/11 (délai de 200 ms), c'était un glisser et la page remontait.
    const cdp = await page.context().newCDPSession(page);
    const x = Math.round(box.x + box.width / 2);
    const y0 = Math.round(box.y + box.height / 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    await page.waitForTimeout(250);
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 - 30 * i }] });
      await page.waitForTimeout(10);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 100);
    expect(await dragged()).toBe(false);
    await expect(dialog(page)).toBeHidden();
    await expect(unranked(page)).toHaveText(`${TOTAL.skins} cards`);
  });

  test('a tap opens Move to…; a long press (500 ms) then a move drags the card to another tier', async ({ page }) => {
    await openEditor(page);
    const card = poolCards(page).first();
    await card.tap();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();

    const [key] = await rankFromPool(page, 'S', 1);
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    const from = await tierCards(page, 'S').first().boundingBox();
    const to = await tierList(page, 'A').boundingBox();
    if (!from || !to) throw new Error('no box');
    const cdp = await page.context().newCDPSession(page);
    const at = (x: number, y: number) => [{ x: Math.round(x), y: Math.round(y) }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from.x + 30, from.y + 40) });
    await page.waitForTimeout(650);
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      const x = from.x + 30 + ((to.x + 40 - (from.x + 30)) * i) / steps;
      const y = from.y + 40 + ((to.y + to.height / 2 - (from.y + 40)) * i) / steps;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x, y) });
      await page.waitForTimeout(16);
    }
    await expect(page.locator('.los-card.is-overlay')).toBeVisible();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(await keysIn(tierCards(page, 'A'))).toEqual([key]);
    await expect(tierCards(page, 'S')).toHaveCount(0);
    await expect(dialog(page)).toBeHidden();
  });
});

test.describe('keyboard', () => {
  test('Space picks a card up, arrows move it, Space drops it, with announcements', async ({ page }) => {
    await openEditor(page);
    const [a, b] = await rankFromPool(page, 'S', 2);
    const first = tierCards(page, 'S').first();
    await liftWithKeyboard(page, first);
    await expect(page.locator('.los-card.is-overlay')).toBeVisible();
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText('Picked up');
    await page.keyboard.press('ArrowRight');
    // dnd-kit calcule la cible au rendu suivant : on attend qu'elle soit annoncée avant de déposer.
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText('is over tier S, position 2 of 2');
    await page.keyboard.press('Space');
    await expect(page.locator('.los-card.is-overlay')).toHaveCount(0);
    expect(await keysIn(tierCards(page, 'S'))).toEqual([b, a]);
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText('dropped in tier S, position 2 of 2');
    // Le dépôt au clavier n'ouvre pas le dialogue.
    await expect(dialog(page)).toBeHidden();
  });

  test('arrow down moves a card to the next tier; Escape cancels a move', async ({ page }) => {
    await openEditor(page);
    const [a] = await rankFromPool(page, 'S', 1);
    await liftWithKeyboard(page, tierCards(page, 'S').first());
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText('Picked up');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.los-tier-items.is-drop-row')).toHaveCount(1);
    await expect(tierList(page, 'A').locator('.los-card.is-ghost')).toHaveCount(1);
    await page.keyboard.press('Escape');
    expect(await keysIn(tierCards(page, 'S'))).toEqual([a]);
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText('Move cancelled');

    await liftWithKeyboard(page, tierCards(page, 'S').first());
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText('Picked up');
    await page.keyboard.press('ArrowDown');
    await expect(tierList(page, 'A').locator('.los-card.is-ghost')).toHaveCount(1);
    await page.keyboard.press('Enter');
    expect(await keysIn(tierCards(page, 'A'))).toEqual([a]);
    await expect(tierCards(page, 'S')).toHaveCount(0);
  });

  test('Enter opens Move to…; D off screen → Last places the card last in D and says so', async ({ page }) => {
    await openEditor(page);
    const d = await rankFromPool(page, 'D', 3);
    // Une carte au fond de la réserve : le rang D est hors écran.
    await page.getByRole('button', { name: /^Show more/ }).click();
    const card = poolCards(page).nth(80);
    const key = await keyOf(card);
    await card.focus();
    await expect(tierList(page, 'D')).not.toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole('button', { name: /^S 0 cards$/ })).toBeFocused();
    await dialog(page).getByRole('button', { name: /^D 3 cards$/ }).click();
    await expect(dialog(page).getByRole('button', { name: /^D 3 cards$/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog(page).getByRole('status')).toHaveText('Position 4 of 4');
    await dialog(page).getByRole('button', { name: 'First position' }).click();
    await expect(dialog(page).getByRole('status')).toHaveText('Position 1 of 4');
    await dialog(page).getByRole('button', { name: 'Last position' }).click();
    await dialog(page).getByRole('button', { name: 'Move here' }).click();
    await expect(dialog(page)).toBeHidden();

    await expect.poll(() => keysIn(tierCards(page, 'D'))).toEqual([...d, key]);
    // Prototype : le déplacement est annoncé (région invisible), sans toast.
    await expect(page.locator('.los-sr[aria-live]')).toHaveText(/moved to tier D, position 4 of 4\.$/);
    const moved = tierCards(page, 'D').nth(3);
    await expect(moved).toBeFocused();
    await expect(moved).toBeInViewport();
    await expect(moved).toHaveAccessibleName(/, tier D, position 4 of 4$/);
  });

  test('Back to Unranked returns a ranked card to the pool @smoke', async ({ page }) => {
    await openEditor(page);
    const [a] = await rankFromPool(page, 'B', 1);
    await moveWithDialog(page, tierCards(page, 'B').first(), 'Unranked');
    await expect(tierCards(page, 'B')).toHaveCount(0);
    await expect(page.locator(`[data-card-key="${a}"]`)).toBeFocused();
  });
});

test.describe('tier menu', () => {
  test('deleting S with 3 cards asks, returns them to Unranked, and Undo puts them back in order', async ({ page }) => {
    await openEditor(page);
    const keys = await rankFromPool(page, 'S', 3);
    await expect(unranked(page)).toHaveText(`${TOTAL.skins - 3} cards`);

    await page.getByRole('button', { name: 'Edit tier S' }).click();
    await expect(dialog(page)).toHaveAccessibleName('Edit tier S');
    expect(await axeBlocking(page)).toEqual([]);
    await dialog(page).getByRole('button', { name: 'Delete tier' }).click();
    await expect(dialog(page).getByRole('alert')).toContainText('3 cards will return to Unranked. You can undo this right after.');
    await expect(dialog(page).getByRole('button', { name: 'Delete and unrank cards' })).toBeFocused();
    await dialog(page).getByRole('button', { name: 'Delete and unrank cards' }).click();
    await expect(dialog(page)).toBeHidden();

    await expect(tierList(page, 'S')).toHaveCount(0);
    await expect(unranked(page)).toHaveText(`${TOTAL.skins} cards`);
    await expect(page.getByRole('button', { name: 'Edit tier A' })).toBeFocused();
    const toast = page.locator('.los-toast').filter({ hasText: 'Tier S deleted. 3 cards returned to Unranked.' });
    await expect(toast).toBeVisible();
    await toast.getByRole('button', { name: 'Undo' }).click();

    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual(keys);
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Tier S');
    await expect(page.getByRole('button', { name: 'Edit tier S' })).toBeFocused();
  });

  test('rename, recolour, move down and add a tier', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Edit tier S' }).click();
    const name = dialog(page).getByRole('textbox', { name: 'Name' });
    await expect(name).toBeFocused();
    await name.fill('God tier');
    await dialog(page).getByRole('button', { name: 'Mint' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Mint' })).toHaveAttribute('aria-pressed', 'true');
    await dialog(page).getByRole('button', { name: 'Move tier down' }).click();
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await expect(dialog(page)).toBeHidden();

    const headings = page.getByRole('heading', { level: 2, name: /^Tier / });
    await expect(headings).toHaveText(['Tier A', 'Tier God tier', 'Tier B', 'Tier C', 'Tier D']);
    await expect(page.locator('.los-tier').nth(1).locator('.los-tier-label')).toHaveCSS('background-color', 'rgb(142, 214, 184)');
    await expect(page.getByRole('button', { name: 'Edit tier God tier' })).toBeFocused();

    // Un nom vide n'est jamais enregistré.
    await page.getByRole('button', { name: 'Edit tier God tier' }).click();
    await name.fill('');
    await page.keyboard.press('Tab');
    await expect(name).toHaveValue('God tier');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Add tier' }).click();
    await expect(headings).toHaveCount(6);
    await expect(headings.last()).toHaveText('Tier S');
    await expect(page.getByRole('button', { name: 'Edit tier S' })).toBeFocused();
  });
});

test.describe('layout', () => {
  test('no horizontal scroll; cards per row match the target size', async ({ page, isMobile }) => {
    await openEditor(page);
    await rankFromPool(page, 'S', isMobile ? 4 : 13);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const tops = await tierCards(page, 'S').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    const perRow = tops.filter((t) => t === tops[0]).length;
    const box = await tierList(page, 'S').locator('.los-card-art').first().boundingBox();
    if (isMobile) {
      expect(perRow).toBe(3);
      expect([box?.width, box?.height]).toEqual([66, 84]);
    } else {
      expect(perRow).toBe(12);
      expect([box?.width, box?.height]).toEqual([96, 120]);
    }
  });
});
