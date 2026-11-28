// T11 — Sauvegarde, restauration, annulation et migration des brouillons.
// E1 (rechargement), E6 (stockage indisponible), E7 (changement de patch), Undo / Redo / Reset.
// Les callbacks de page.evaluate et addInitScript s'exécutent dans le navigateur.
/// <reference lib="dom" />
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';

const STORE_KEY = 'league-of-skins:v1';
const PRESTIGE_FUZZ = 105015;
const NEW_SKIN = 105099;

const tierList = (page: Page, label: string) => page.getByRole('list', { name: `Tier ${label}`, exact: true });
const tierCards = (page: Page, label: string) => tierList(page, label).getByRole('button');
const poolCards = (page: Page) => page.getByRole('list', { name: /^Unranked/ }).getByRole('button');
const cardOf = (page: Page, key: number) => page.locator(`[data-card-key="${key}"]`);
const dialog = (page: Page) => page.getByRole('dialog');
const alertdialog = (page: Page) => page.getByRole('alertdialog');
const toast = (page: Page) => page.locator('.los-toast');
const saveStatus = (page: Page) => page.locator('.los-save');
const keysIn = async (list: Locator) => list.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-card-key'))));

async function openEditor(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('[data-card-key]').first()).toBeVisible();
}

/** « Move to… » : la première carte de la réserve, en dernier dans `tier`. */
async function rankFirst(page: Page, tier: string): Promise<number> {
  const card = poolCards(page).first();
  const key = Number(await card.getAttribute('data-card-key'));
  await card.click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole('button', { name: new RegExp(`^${tier} \\d+ cards?$`) }).click();
  await dialog(page).getByRole('button', { name: 'Move here' }).click();
  await expect(dialog(page)).toBeHidden();
  return key;
}

/** Brouillon stocké (via le débounce de 300 ms) pour `key`. */
async function storedDraft(page: Page, key: string) {
  return page.waitForFunction(
    ([storeKey, draftKey]) => {
      const raw = localStorage.getItem(storeKey as string);
      return raw ? (JSON.parse(raw) as { drafts: Record<string, unknown> }).drafts[draftKey as string] : undefined;
    },
    [STORE_KEY, key],
  );
}

async function axeBlocking(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test.describe('E1 — reload', () => {
  test('a ranking and the theme survive a reload; the draft is announced once and shown on the home page', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openEditor(page, '/edit/single/Fizz');
    const a = await rankFirst(page, 'S');
    const b = await rankFirst(page, 'S');
    const c = await rankFirst(page, 'A');
    await expect(saveStatus(page)).toContainText('Saved on this device');
    await storedDraft(page, 'single:105');
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.reload();
    await expect(tierCards(page, 'S')).toHaveCount(2);
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([a, b]);
    await expect.poll(() => keysIn(tierCards(page, 'A'))).toEqual([c]);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(toast(page)).toContainText('Draft restored — 3 cards ranked.');
    await toast(page).getByRole('button', { name: 'Dismiss message' }).click();
    await expect(toast(page)).toHaveCount(0);

    // Accueil : badge du dernier brouillon du mode ; sélecteur : la sélection revient et le CTA rouvre le brouillon.
    await page.getByRole('link', { name: 'League of Skins' }).click();
    await expect(page.locator('[data-mode="single"] .los-mode-draft')).toHaveText('Draft: 3 ranked');
    await page.locator('a.los-mode[data-mode="single"]').click();
    await expect(page).toHaveURL('/select/single?scope=Fizz');
    await expect(page.getByRole('button', { name: 'Open tier list' })).toBeVisible();
    await page.getByRole('button', { name: 'Open tier list' }).click();
    await expect(tierCards(page, 'S')).toHaveCount(2);
    // Une seule annonce par session.
    await expect(toast(page)).toHaveCount(0);
  });

  test('a change made just before closing the page is not lost (flush on pagehide)', async ({ page }) => {
    await openEditor(page, '/edit/single/Fizz');
    const key = await rankFirst(page, 'S');
    // Sans attendre le débounce : la navigation déclenche pagehide.
    await page.goto('/');
    await openEditor(page, '/edit/single/Fizz');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([key]);
  });
});

test.describe('E6 — storage unavailable', () => {
  test('setItem throws: the error state shows, the work stays in memory and editing goes on', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function setItem() {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      };
    });
    await openEditor(page, '/edit/single/Fizz');
    const a = await rankFirst(page, 'S');
    await expect(saveStatus(page)).toContainText('Not saved — browser storage is unavailable. Keep this tab open.');
    await expect(saveStatus(page)).toHaveAttribute('role', 'status');
    const b = await rankFirst(page, 'B');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([a]);
    await expect.poll(() => keysIn(tierCards(page, 'B'))).toEqual([b]);

    // Retour à l'accueil sans recharger : le brouillon est toujours là, l'erreur reste affichée.
    await page.getByRole('link', { name: 'League of Skins' }).click();
    await expect(saveStatus(page)).toContainText('Not saved');
    await page.goBack();
    await expect(tierCards(page, 'S')).toHaveCount(1);
    // Le pointeur quitte le nom du produit (son survol baisse l'opacité) avant l'audit.
    await page.mouse.move(0, 600);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await axeBlocking(page)).toEqual([]);
  });
});

test.describe('E7 — patch change', () => {
  test('a draft saved on 16.23.1 opens on 16.24.1 with its positions and choices', async ({ page }) => {
    const manifest = JSON.parse(readFileSync(new URL('../../public/catalog/current.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    const catalog = JSON.parse(readFileSync(new URL(`../../public/catalog/${String(manifest.version)}/catalog.json`, import.meta.url), 'utf8')) as {
      version: string;
      skins: { id: number }[];
    };
    const v2 = {
      ...catalog,
      version: '16.24.1',
      skins: [
        ...catalog.skins.filter((s) => s.id !== PRESTIGE_FUZZ),
        { id: NEW_SKIN, championId: 105, num: 99, name: 'Brand New Fizz', isBase: false, rarityId: 'epic', familyIds: [] },
      ],
    };
    await page.route('**/catalog/current.json', (route) =>
      // Copie à empreinte (T12) : `/catalog-files/<16 hex>.json`.
      route.fulfill({ json: { ...manifest, version: '16.24.1', path: '/catalog-files/1624100000000000.json' } }),
    );
    await page.route('**/catalog-files/1624100000000000.json', (route) => route.fulfill({ json: v2 }));

    const tier = (id: string, label: string, color: string, items: number[]) => ({ id, label, color, items });
    const store = {
      v: 1,
      savedAt: '2026-11-27T12:00:00.000Z',
      lastScope: { single: 'single:105', best: 'best:all' },
      drafts: {
        'single:105': {
          schemaVersion: 1,
          catalogVersion: '16.23.1',
          title: 'Fizz',
          tiers: [tier('t1', 'S', '#E9A07A', [PRESTIGE_FUZZ, 105000]), tier('t2', 'A', '#E6C36A', [105004])],
          choice: {},
        },
        'best:all': {
          schemaVersion: 1,
          catalogVersion: '16.23.1',
          title: 'Best Skin per Champion',
          tiers: [tier('t1', 'S', '#E9A07A', [105, 50]), tier('t2', 'A', '#E6C36A', [])],
          choice: { 105: PRESTIGE_FUZZ, 50: 50011 },
        },
      },
    };
    await page.addInitScript(
      ([key, value]) => {
        if (!localStorage.getItem(key as string)) localStorage.setItem(key as string, value as string);
      },
      [STORE_KEY, JSON.stringify(store)],
    );

    await openEditor(page, '/edit/single/Fizz');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([PRESTIGE_FUZZ, 105000]);
    await expect.poll(() => keysIn(tierCards(page, 'A'))).toEqual([105004]);
    await expect(cardOf(page, PRESTIGE_FUZZ)).toHaveAccessibleName(/^Unavailable entry, /);
    await expect(toast(page)).toContainText('Draft restored — 3 cards ranked. 1 entry is no longer in patch 16.24.1.');
    // La nouvelle clé arrive en réserve.
    await expect(cardOf(page, NEW_SKIN)).toBeVisible();
    await expect.poll(() => keysIn(poolCards(page))).toContain(NEW_SKIN);
    // Le brouillon migré est réécrit avec la nouvelle version.
    await expect.poll(async () => (await (await storedDraft(page, 'single:105')).jsonValue()) as { catalogVersion: string }).toMatchObject({
      catalogVersion: '16.24.1',
    });

    await openEditor(page, '/edit/best');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([105, 50]);
    await expect(cardOf(page, 50)).toHaveAccessibleName(/Hextech/);
    const saved = (await (await storedDraft(page, 'best:all')).jsonValue()) as { choice: Record<string, number> };
    expect(saved.choice).toEqual({ 105: PRESTIGE_FUZZ, 50: 50011 });
  });
});

test.describe('Undo, Redo and Reset', () => {
  test('Undo button and shortcuts walk the history; Reset asks first, keeps the tiers and can be undone', async ({ page }) => {
    await openEditor(page, '/edit/single/Fizz');
    const tools = page.locator('.los-tools');
    const undo = tools.getByRole('button', { name: 'Undo', exact: true });
    const reset = tools.getByRole('button', { name: 'Reset', exact: true });
    await expect(undo).toHaveAttribute('aria-disabled', 'true');

    const a = await rankFirst(page, 'S');
    const b = await rankFirst(page, 'S');
    await expect(undo).not.toHaveAttribute('aria-disabled');
    await undo.click();
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([a]);
    // Prototype : « Last change undone. » est annoncé, sans toast.
    await expect(page.locator('.los-sr[aria-live]')).toHaveText(/^Last change undone: .+ moved to tier S, position 2 of 2\.$/);

    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('ControlOrMeta+z');
    await expect(tierCards(page, 'S')).toHaveCount(0);
    await expect(undo).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([a]);
    await page.keyboard.press('ControlOrMeta+y');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([a, b]);

    // Reset garde les rangs (un rang renommé reste renommé) et le titre.
    await page.getByRole('button', { name: 'Edit tier A' }).click();
    await dialog(page).getByRole('textbox', { name: 'Name' }).fill('Great');
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await reset.click();
    await expect(alertdialog(page)).toBeVisible();
    await expect(alertdialog(page)).toHaveAccessibleName('Reset this tier list?');
    await expect(alertdialog(page)).toContainText('All 2 ranked cards go back to Unranked. Your tiers, title and skin choices are kept, and you can undo right after.');
    await expect(alertdialog(page).getByRole('button', { name: 'Reset tier list' })).toBeFocused();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await axeBlocking(page)).toEqual([]);
    await alertdialog(page).getByRole('button', { name: 'Reset tier list' }).click();
    await expect(alertdialog(page)).toBeHidden();
    await expect(tierCards(page, 'S')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Tier Great' })).toBeVisible();
    await expect(reset).toBeFocused();
    await expect(toast(page)).toContainText('Tier list reset. Every card is back in Unranked.');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([a, b]);

    // L'état annulé est celui qui est sauvegardé.
    await expect
      .poll(async () => ((await (await storedDraft(page, 'single:105')).jsonValue()) as { tiers: { items: number[] }[] }).tiers[0]?.items)
      .toEqual([a, b]);
    await page.reload();
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([a, b]);
  });

  test('the title is editable, saved, and restored to the default when left empty', async ({ page }) => {
    await openEditor(page, '/edit/single/Fizz');
    const title = page.getByRole('textbox', { name: 'Tier list title' });
    await expect(title).toHaveValue('Fizz skins');
    await title.fill('Fizz, ranked');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fizz, ranked');
    await expect.poll(async () => ((await (await storedDraft(page, 'single:105')).jsonValue()) as { title: string }).title).toBe('Fizz, ranked');
    await page.reload();
    await expect(title).toHaveValue('Fizz, ranked');
    await title.fill('');
    await title.blur();
    await expect(title).toHaveValue('Fizz skins');
  });
});
