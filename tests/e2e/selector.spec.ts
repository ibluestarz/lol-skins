// T09 — Sélecteurs, périmètre dans l'URL, barre de la réserve.
// E3 : Skin Lines (Star Guardian + PROJECT, sans doublon, badges de gamme).
// E4 : Single et Selected Champions (recherche sans effet sur les rangs, retrait puis restauration d'un champion).
// E9 : Skin Rarity (Mythic) et tri Rarity de la réserve.
/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';

const tierCards = (page: Page, label: string) => page.getByRole('list', { name: `Tier ${label}`, exact: true }).getByRole('button');
const poolCards = (page: Page) => page.getByRole('list', { name: /^Unranked/ }).getByRole('button');
/** Compteur de la réserve (pastille à côté du titre « Unranked »). */
const unranked = (page: Page) => page.locator('.los-pool-title .los-count-pill');
const dialog = (page: Page) => page.getByRole('dialog');
const counter = (page: Page) => page.locator('.los-count');
const cta = (page: Page) => page.getByRole('button', { name: /^(Create|Open) tier list$/ });
const scope = (page: Page) => page.getByRole('group', { name: 'Tier list scope' });
const keysIn = async (list: Locator) => list.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-card-key'))));
const groupHeadings = (page: Page) => page.locator('.los-group > span:not(.los-count-pill)');

/** « Move to… » : rang puis dernière position. */
async function moveTo(page: Page, card: Locator, tier: string) {
  await card.click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole('button', { name: new RegExp(`^${tier} \\d+ cards?$`) }).click();
  await dialog(page).getByRole('button', { name: 'Move here' }).click();
  await expect(dialog(page)).toBeHidden();
}

/** Coche une option du sélecteur après l'avoir trouvée par la recherche (liste longue, résumé collant sur mobile). */
async function pick(page: Page, search: string, name: RegExp) {
  const box = page.getByRole('searchbox');
  await box.fill(search);
  await page.getByRole('checkbox', { name }).or(page.getByRole('radio', { name })).check();
  await box.fill('');
}

async function axeBlocking(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

test.describe('E3 — Skin Lines', () => {
  test('Star Guardian + PROJECT: one list of 72 cards without duplicates, with line badges', async ({ page }) => {
    await page.goto('/select/lines');
    await expect(page.getByRole('heading', { level: 1, name: 'Skin Lines' })).toBeVisible();
    await expect(page.getByText('107 skin lines', { exact: true })).toBeAttached();

    // Recherche tolérante : « KDA » trouve K/DA.
    await page.getByRole('searchbox', { name: 'Find a skin line' }).fill('KDA');
    await expect(page.getByRole('checkbox', { name: /^K\/DA/ })).toBeVisible();
    await expect(page.getByText('1 of 107 skin lines')).toBeAttached();
    await page.getByRole('searchbox').fill('no such line');
    await expect(page.getByText('No matching results.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).first().click();

    // CTA sans sélection (aria-disabled, toujours focalisable) : il ne part pas, l'aide le dit.
    await cta(page).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/select/lines');
    await expect(page.getByText('Select at least one to continue.')).toBeVisible();

    await pick(page, 'star guardian', /^Star Guardian 27 champions · 39 skins/);
    await pick(page, 'project', /^PROJECT 28 champions · 33 skins/);
    await expect(counter(page)).toHaveText('72 skins across 2 skin lines');
    await expect(page).toHaveURL('/select/lines?scope=project+star-guardian');
    await expect(page.getByRole('list', { name: 'Selected' }).getByRole('listitem')).toHaveCount(2);
    await expect(cta(page)).toHaveText('Create tier list');

    await cta(page).click();
    await expect(page).toHaveURL('/edit/lines/project+star-guardian');
    await expect(page.getByRole('heading', { level: 1, name: 'PROJECT + Star Guardian' })).toBeAttached();
    await expect(unranked(page)).toHaveText('72 cards');
    await page.getByRole('button', { name: /^Show more/ }).click();
    await expect(poolCards(page)).toHaveCount(72);
    const keys = await keysIn(poolCards(page));
    expect(new Set(keys).size).toBe(72);
    // Badge de gamme visible et lu.
    await expect(poolCards(page).first()).toHaveAccessibleName(/^(Star Guardian|PROJECT)( · (Star Guardian|PROJECT))?, .+, Unranked$/);
    await expect(page.locator('.los-badge').first()).toBeVisible();
    // Rareté en sous-titre (étape 6).
    await expect(page.locator('.los-card-sub').first()).toHaveText(/^(Transcendent|Exalted|Ultimate|Mythic|Legendary|Epic|Rare|Standard)$/);

    // Revenir au sélecteur : la sélection est pré-remplie et le CTA ouvre le brouillon existant.
    await scope(page).getByRole('link', { name: 'Edit skin lines' }).click();
    await expect(page).toHaveURL('/select/lines?scope=project+star-guardian');
    await expect(cta(page)).toHaveText('Open tier list');
  });

  test('a single line has no badge and no removable chip', async ({ page }) => {
    await page.goto('/edit/lines/star-guardian');
    await expect(unranked(page)).toHaveText('39 cards');
    await expect(page.locator('.los-badge')).toHaveCount(0);
    await expect(scope(page).getByRole('button', { name: /^Remove/ })).toHaveCount(0);
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`selector and scoped editor pass axe (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.goto('/select/lines?scope=project+star-guardian');
      await expect(counter(page)).toHaveText('72 skins across 2 skin lines');
      expect(await axeBlocking(page)).toEqual([]);
      await page.goto('/select/rarity?scope=mythic');
      await expect(counter(page)).toHaveText('173 skins across 1 rarity');
      expect(await axeBlocking(page)).toEqual([]);
      await page.goto('/edit/lines/project+star-guardian');
      await page.getByRole('combobox', { name: 'Sort unranked cards' }).selectOption('rarity');
      await expect(groupHeadings(page).first()).toBeVisible();
      expect(await axeBlocking(page)).toEqual([]);
    });
  }
});

test.describe('E4 — Single and Selected Champions', () => {
  test('Single: radios, then Fizz opens 14 cards at /edit/single/Fizz', async ({ page }) => {
    await page.goto('/select/single');
    await pick(page, 'fizz', /^Fizz 14 skins/);
    await pick(page, 'swain', /^Swain 11 skins/);
    // Un seul choix : Swain remplace Fizz.
    await expect(page.getByRole('list', { name: 'Selected' }).getByRole('listitem')).toHaveText(['Swain']);
    await pick(page, 'fizz', /^Fizz 14 skins/);
    await expect(counter(page)).toHaveText('14 skins');
    await cta(page).click();
    await expect(page).toHaveURL('/edit/single/Fizz');
    await expect(unranked(page)).toHaveText('14 cards');
    await expect(scope(page).getByRole('link', { name: 'Change champion' })).toHaveAttribute('href', '/select/single?scope=Fizz');
    await expect(scope(page).getByRole('link', { name: 'Add champions' })).toHaveAttribute('href', '/select/multi?scope=Fizz');
  });

  test('Swain + Fizz: search never moves ranked cards; removing Fizz then adding it back restores the draft', async ({ page }) => {
    await page.goto('/select/multi');
    await pick(page, 'swain', /^Swain 11 skins/);
    await expect(page.getByText('One champion opens a Single Champion list. Add another to compare.')).toBeVisible();
    await pick(page, 'fizz', /^Fizz 14 skins/);
    await expect(counter(page)).toHaveText('25 skins from 2 champions');
    await cta(page).click();
    await expect(page).toHaveURL('/edit/multi/Fizz+Swain');
    await expect(page.getByRole('heading', { level: 1, name: 'Fizz + Swain' })).toBeAttached();

    // Deux cartes Swain en S, une carte Fizz en A.
    const search = page.getByRole('searchbox', { name: 'Search unranked cards' });
    await search.fill('swain');
    await expect(poolCards(page)).toHaveCount(11);
    await moveTo(page, poolCards(page).first(), 'S');
    await moveTo(page, poolCards(page).first(), 'S');
    await search.fill('fizz');
    await expect(poolCards(page)).toHaveCount(14);
    await moveTo(page, poolCards(page).first(), 'A');
    const s = await keysIn(tierCards(page, 'S'));
    const a = await keysIn(tierCards(page, 'A'));
    expect(s.every((k) => Math.floor(k / 1000) === 50)).toBe(true);

    // La recherche « Fizz » ne touche ni les rangs, ni l'URL, ni le périmètre.
    await expect(poolCards(page)).toHaveCount(13);
    expect(await keysIn(tierCards(page, 'S'))).toEqual(s);
    await expect(page).toHaveURL('/edit/multi/Fizz+Swain');
    await expect(scope(page).locator('.los-chip')).toHaveText(['Swain', 'Fizz']);

    // Retirer Fizz : brouillon voisin Swain, rangs Swain repris.
    await scope(page).getByRole('button', { name: 'Remove Fizz from this tier list' }).click();
    await expect(page).toHaveURL('/edit/single/Swain');
    await expect(page.locator('.los-toast').filter({ hasText: 'Removed Fizz · 2 ranked cards kept' })).toBeVisible();
    expect(await keysIn(tierCards(page, 'S'))).toEqual(s);
    await expect(tierCards(page, 'A')).toHaveCount(0);
    // Filtres temporaires : la recherche repart de zéro dans un autre brouillon.
    await expect(page.getByRole('searchbox', { name: 'Search unranked cards' })).toHaveValue('');

    // Réajouter Fizz : le brouillon Swain + Fizz revient tel quel.
    await scope(page).getByRole('link', { name: 'Add champions' }).click();
    await expect(page).toHaveURL('/select/multi?scope=Swain');
    await expect(page.getByRole('list', { name: 'Selected' }).getByRole('listitem')).toHaveText(['Swain']);
    await pick(page, 'fizz', /^Fizz 14 skins/);
    await expect(cta(page)).toHaveText('Open tier list');
    await cta(page).click();
    await expect(page).toHaveURL('/edit/multi/Fizz+Swain');
    expect(await keysIn(tierCards(page, 'S'))).toEqual(s);
    expect(await keysIn(tierCards(page, 'A'))).toEqual(a);
  });

  test('Group by champion, No matching results and Clear filters', async ({ page }) => {
    await page.goto('/edit/multi/Fizz+Swain');
    await page.getByRole('checkbox', { name: 'Group by champion' }).check();
    await expect(groupHeadings(page)).toHaveText(['Fizz', 'Swain']);
    await page.getByRole('combobox', { name: 'Sort unranked cards' }).selectOption('rarity');
    // Le tri Rarity groupe déjà par rareté : « Group by champion » disparaît (maquette).
    await expect(page.getByRole('checkbox', { name: 'Group by champion' })).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('zzzz');
    await expect(page.getByText('No matching results')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search and filters' }).click();
    await expect(poolCards(page)).toHaveCount(25);
    await expect(page.getByRole('searchbox', { name: 'Search unranked cards' })).toBeFocused();
  });

  test('non-canonical URLs redirect; unknown champions explain and link back', async ({ page }) => {
    await page.goto('/edit/multi/swain+105');
    await expect(page).toHaveURL('/edit/multi/Fizz+Swain');
    await page.goto('/edit/multi/wukong');
    await expect(page).toHaveURL('/edit/single/MonkeyKing');
    await page.goto('/edit/multi/Swain+Nobody');
    await expect(page.getByRole('heading', { level: 1, name: 'This tier list can’t be opened' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Nobody is not in the current skin catalog.');
    await expect(page.getByRole('link', { name: 'Choose again' })).toHaveAttribute('href', '/select/multi');
  });
});

test.describe('E9 — Skin Rarity and the Rarity sort', () => {
  test('Mythic: exactly the 173 Mythic skins, no base skin', async ({ page }) => {
    await page.goto('/select/rarity');
    await expect(page.getByRole('checkbox')).toHaveCount(8);
    await page.getByRole('checkbox', { name: /^Mythic/ }).check();
    await expect(counter(page)).toHaveText('173 skins across 1 rarity');
    await cta(page).click();
    await expect(page).toHaveURL('/edit/rarity/mythic');
    await expect(unranked(page)).toHaveText('173 cards');
    // Filtre de rareté de la maquette : toutes les raretés, puis les bases.
    await expect(page.getByRole('combobox', { name: 'Filter by rarity' }).locator('option')).toHaveText([
      'All', 'Transcendent', 'Exalted', 'Ultimate', 'Mythic', 'Legendary', 'Epic', 'Rare', 'Standard', 'Base skins',
    ]);
    for (const name of await poolCards(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''))) {
      expect(name).toMatch(/, Mythic, Unranked$/);
    }
  });

  test('Full + Rarity sort: Transcendent first, Base skins last, ranks untouched', async ({ page }) => {
    await page.goto('/edit/full');
    await expect(poolCards(page).first()).toBeVisible();
    await moveTo(page, poolCards(page).first(), 'S');
    await moveTo(page, poolCards(page).nth(3), 'S');
    const s = await keysIn(tierCards(page, 'S'));

    await page.getByRole('combobox', { name: 'Sort unranked cards' }).selectOption('rarity');
    await expect(groupHeadings(page)).toHaveText(['Transcendent', 'Exalted', 'Ultimate', 'Mythic']);
    expect(await keysIn(tierCards(page, 'S'))).toEqual(s);

    // Les groupes suivent l'ordre du §4 jusqu'aux bases, en dernier (vu sur un champion).
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('swain');
    await expect(groupHeadings(page)).toHaveText(['Mythic', 'Epic', 'Standard', 'Base skins']);

    // La rareté est cherchable (« mythic » : 173 Mythic + « Mythic Cassiopeia », Standard, par son nom).
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('mythic');
    await expect(page.locator('.los-result')).toHaveText('174 of 2138 shown');

    // Filtre de rareté (design.md).
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('');
    await page.getByRole('combobox', { name: 'Filter by rarity' }).selectOption('base');
    await expect(groupHeadings(page)).toHaveText(['Base skins']);
    expect(await keysIn(tierCards(page, 'S'))).toEqual(s);
  });
});
