// T13 — Parcours complets de docs/recette.md §1 : E1 (enchaîné), E2 (Full), E8 (les six modes).
// Les callbacks de page.evaluate s'exécutent dans le navigateur.
/// <reference lib="dom" />
import {
  brandLink,
  cardOf,
  dialog,
  expect,
  keysIn,
  moveWithDialog,
  openEditor,
  type Page,
  pick,
  poolCards,
  poolSearch,
  rankFirst,
  selectorCta,
  storedDraft,
  test,
  tierCards,
  toast,
  unranked,
} from './support/index.ts';
import { catalogTotals } from './support/catalog.ts';

/** Totaux du catalogue servi (figé par défaut, réel avec E2E_CATALOG=live) : jamais en dur (T14). */
const TOTAL = catalogTotals();

const SWAIN = 50;
const FIZZ = 105;
const HEXTECH_SWAIN = 50011;
const TYRANT_SWAIN = 50003;
const picker = (page: Page) => page.getByRole('dialog', { name: /^Choose a skin for / });

/** Mode Best : « Move <champion> to… » depuis le sélecteur de skin (le clic sur une carte ouvre le sélecteur). */
async function rankBest(page: Page, key: number, tier: string) {
  await cardOf(page, key).click();
  await expect(picker(page)).toBeVisible();
  await picker(page).getByRole('button', { name: /^Move .+ to…$/ }).click();
  const move = page.getByRole('dialog', { name: /^Move / });
  await move.getByRole('button', { name: new RegExp(`^${tier} \\d+ cards?$`) }).click();
  await move.getByRole('button', { name: 'Move here' }).click();
  await expect(move).toBeHidden();
}

test.describe('E1 — Best, chained', () => {
  test('Hextech in the pool, ranked in S, then Crystal Rose from S: one Swain card, S position 1, Fizz untouched, survives a reload @smoke', async ({ page }) => {
    await openEditor(page, '/edit/best');
    await poolSearch(page).fill('swain');
    await expect(poolCards(page)).toHaveCount(1);

    // Choisir Hextech depuis la réserve.
    await cardOf(page, SWAIN).click();
    await picker(page).getByRole('button', { name: /^Hextech Swain/ }).click();
    await expect(picker(page)).toBeHidden();
    await expect(cardOf(page, SWAIN)).toHaveAccessibleName('Swain, Hextech Swain, Mythic, Unranked');

    // Glisser en S (chemin garanti : « Move to… »), puis Fizz derrière.
    await rankBest(page, SWAIN, 'S');
    await poolSearch(page).fill('fizz');
    await rankBest(page, FIZZ, 'S');
    expect(await keysIn(tierCards(page, 'S'))).toEqual([SWAIN, FIZZ]);
    const fizzName = 'Fizz, Base skin, tier S, position 2 of 2';
    await expect(cardOf(page, FIZZ)).toHaveAccessibleName(fizzName);

    // Crystal Rose depuis S : la place ne change pas.
    await cardOf(page, SWAIN).click();
    await expect(picker(page).getByRole('button', { name: /^Hextech Swain/ })).toHaveAttribute('aria-current', 'true');
    await picker(page).getByRole('button', { name: /^Crystal Rose Swain/ }).click();
    await expect(toast(page).filter({ hasText: 'Swain now shows' })).toContainText('Position unchanged: S, 1 of 2.');
    await expect(cardOf(page, SWAIN)).toHaveCount(1);
    await expect(cardOf(page, SWAIN)).toHaveAccessibleName('Swain, Crystal Rose Swain, Epic, tier S, position 1 of 2');
    await expect(cardOf(page, FIZZ)).toHaveAccessibleName(fizzName);
    await storedDraft(page, 'best:all');
    await expect
      .poll(async () => ((await (await storedDraft(page, 'best:all')).jsonValue()) as { choice: Record<string, number> }).choice)
      .toEqual({ [SWAIN]: 50012 });

    await page.reload();
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([SWAIN, FIZZ]);
    await expect(cardOf(page, SWAIN)).toHaveAccessibleName('Swain, Crystal Rose Swain, Epic, tier S, position 1 of 2');
    await expect(cardOf(page, FIZZ)).toHaveAccessibleName(fizzName);
  });
});

test.describe('E2 — Full Collection', () => {
  test('Swain Hextech in S and Swain Tyrant in C: two Swain cards in two tiers; ranked + unranked = every entry', async ({ page }) => {
    await openEditor(page, '/edit/full');
    await expect(unranked(page)).toHaveText(`${TOTAL.skins} cards`);
    await poolSearch(page).fill('swain');
    await expect(poolCards(page)).toHaveCount(11);
    await moveWithDialog(page, cardOf(page, HEXTECH_SWAIN), 'S');
    await moveWithDialog(page, cardOf(page, TYRANT_SWAIN), 'C');
    expect(await keysIn(tierCards(page, 'S'))).toEqual([HEXTECH_SWAIN]);
    expect(await keysIn(tierCards(page, 'C'))).toEqual([TYRANT_SWAIN]);
    await expect(cardOf(page, HEXTECH_SWAIN)).toHaveAccessibleName('Hextech Swain, Mythic, tier S, position 1 of 1');
    await expect(cardOf(page, TYRANT_SWAIN)).toHaveAccessibleName('Tyrant Swain, Epic, tier C, position 1 of 1');
    await expect(poolCards(page)).toHaveCount(9);

    // Sans filtre : classés + réserve = total du périmètre.
    await poolSearch(page).fill('');
    await expect(unranked(page)).toHaveText(`${TOTAL.skins - 2} cards`);
    const ranked = await page.locator('.los-tier [data-card-key]').count();
    expect(ranked + TOTAL.skins - 2).toBe(TOTAL.skins);
  });
});

/** Les huit modes : chemin de la carte d'accueil, sélection éventuelle, URL de l'éditeur attendue. */
const MODES = [
  { id: 'best', name: 'Best Skin per Champion', edit: '/edit/best' },
  { id: 'full', name: 'Full Collection', edit: '/edit/full' },
  { id: 'lines', name: 'Skin Lines', select: [['star guardian', /^Star Guardian/]], edit: '/edit/lines/star-guardian' },
  { id: 'single', name: 'Single Champion', select: [['fizz', /^Fizz/]], edit: '/edit/single/Fizz' },
  { id: 'multi', name: 'Selected Champions', select: [['swain', /^Swain/], ['fizz', /^Fizz/]], edit: '/edit/multi/Fizz+Swain' },
  { id: 'rarity', name: 'Skin Rarity', select: [['mythic', /^Mythic/]], edit: '/edit/rarity/mythic' },
  { id: 'emotes', name: 'Emotes', edit: '/edit/emotes' },
  { id: 'icons', name: 'Summoner Icons', edit: '/edit/icons' },
  { id: 'items', name: 'Items', edit: '/edit/items' },
] as const satisfies readonly { id: string; name: string; edit: string; select?: readonly (readonly [string, RegExp])[] }[];

test.describe('E8 — the nine modes, the brand, the theme', () => {
  test('every mode opens, ranks and is kept; the brand goes home without loss; Dark → Light mid-ranking survives a reload @smoke', async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    const cards = page.getByRole('navigation', { name: 'Tier list modes' }).getByRole('link');
    await expect(cards).toHaveCount(MODES.length);
    for (const [i, mode] of MODES.entries()) await expect(cards.nth(i)).toContainText(mode.name);

    const ranked: Record<string, number> = {};
    for (const mode of MODES) {
      await page.locator(`a.los-mode[data-mode="${mode.id}"]`).click();
      if ('select' in mode) {
        for (const [search, name] of mode.select) await pick(page, search, name);
        await selectorCta(page).click();
      }
      await expect(page).toHaveURL(mode.edit);
      await expect(page.locator('[data-card-key]').first()).toBeVisible();
      if (mode.id === 'best') {
        ranked[mode.id] = Number(await poolCards(page).first().getAttribute('data-card-key'));
        await rankBest(page, ranked[mode.id] as number, 'S');
      } else {
        ranked[mode.id] = await rankFirst(page, 'S');
      }
      // Dark → Light pendant le classement (dernier mode).
      if (mode.id === 'icons') {
        await page.getByRole('button', { name: 'Switch to light mode' }).click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      }
      await brandLink(page).click();
      await expect(page).toHaveURL('/');
      await expect(page.locator(`[data-mode="${mode.id}"] .los-mode-draft`)).toHaveText('Draft: 1 ranked');
    }

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    for (const mode of MODES) await expect(page.locator(`[data-mode="${mode.id}"] .los-mode-draft`)).toHaveText('Draft: 1 ranked');

    // Rouvrir chaque sélecteur : la sélection revient, le CTA rouvre le brouillon ; chaque classement est intact.
    for (const mode of MODES) {
      await page.locator(`a.los-mode[data-mode="${mode.id}"]`).click();
      if ('select' in mode) {
        await expect(page.getByRole('list', { name: 'Selected' }).getByRole('listitem')).toHaveCount(mode.select.length);
        await expect(selectorCta(page)).toHaveText('Open tier list');
        await selectorCta(page).click();
      }
      await expect(page).toHaveURL(mode.edit);
      await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([ranked[mode.id]]);
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
      await brandLink(page).click();
    }
    await expect(dialog(page)).toHaveCount(0);
  });
});
