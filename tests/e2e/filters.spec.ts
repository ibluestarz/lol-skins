// Demandes du 29/11 : filtre « Gender » de la réserve (interrupteur à trois positions) et « Select all » des Skin Lines.
import { axeBlocking, expect, openEditor, type Page, poolCards, test, unranked } from './support/index.ts';
import { publishedCatalog } from './support/catalog.ts';
import { championGender } from '../../src/catalog/genders.ts';

const gender = (page: Page) => page.getByRole('group', { name: 'Gender' });

test.describe('Gender filter', () => {
  test('Female / Both / Male filter the pool; genderless champions stay in both; Clear search and filters resets it @smoke', async ({ page }) => {
    const champions = publishedCatalog().champions;
    const female = champions.filter((c) => championGender(c.alias) !== 'male').length;
    const male = champions.filter((c) => championGender(c.alias) !== 'female').length;
    await openEditor(page, '/edit/best');
    await expect(gender(page).getByRole('radio', { name: 'Both' })).toBeChecked();

    // Les boutons radio couvrent chaque libellé (transparents) : un clic sur « Female » les coche.
    await gender(page).getByRole('radio', { name: 'Female', exact: true }).click();
    await expect(page.getByText(`${female} of ${champions.length} shown`)).toBeVisible();
    await expect(gender(page)).toHaveAttribute('data-value', 'female');
    const names = await poolCards(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    expect(names.some((n) => n.startsWith('Ahri'))).toBe(true);
    expect(names.some((n) => n.startsWith('Swain'))).toBe(false);

    await gender(page).getByRole('radio', { name: 'Male', exact: true }).click();
    await expect(page.getByText(`${male} of ${champions.length} shown`)).toBeVisible();

    // Recherche d'une championne avec le filtre Male : aucun résultat, puis « Clear search and filters » remet tout.
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('ahri');
    await expect(page.getByText('No matching results')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search and filters' }).click();
    await expect(gender(page).getByRole('radio', { name: 'Both' })).toBeChecked();
    await expect(unranked(page)).toHaveText(`${champions.length} cards`);
  });

  test('the switch works with the keyboard (arrow keys) and passes axe', async ({ page }) => {
    await openEditor(page, '/edit/single/Fizz');
    await gender(page).getByRole('radio', { name: 'Both' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(gender(page).getByRole('radio', { name: 'Male', exact: true })).toBeChecked();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(gender(page).getByRole('radio', { name: 'Female', exact: true })).toBeChecked();
    // Fizz est un champion : Female le masque entièrement.
    await expect(page.getByText('No matching results')).toBeVisible();
    expect(await axeBlocking(page)).toEqual([]);
  });
});

test.describe('Skin Lines: Select all', () => {
  test('selects every listed skin line, then clears them; with a search, only the lines shown @smoke', async ({ page }) => {
    await page.goto('/select/lines');
    // count() n'attend pas : on attend d'abord que le catalogue ait rempli la liste.
    await expect(page.getByRole('checkbox').first()).toBeVisible();
    const listed = await page.getByRole('checkbox').count();
    expect(listed).toBeGreaterThan(100);
    await page.getByRole('button', { name: 'Select all', exact: true }).click();
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(listed);
    await expect(page.locator('.los-count')).toContainText(`across ${listed} skin lines`);
    await expect(page.locator('.los-toast')).toContainText(`${listed} skin lines selected.`);
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);

    await page.getByRole('searchbox').fill('star');
    await expect(page.getByRole('checkbox')).not.toHaveCount(listed);
    const shown = await page.getByRole('checkbox').count();
    await page.getByRole('button', { name: `Select all ${shown} shown` }).click();
    await page.getByRole('searchbox').fill('');
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(shown);
    await page.getByRole('button', { name: /^Create tier list$/ }).click();
    await expect(page).toHaveURL(/\/edit\/lines\//);
  });
});

test.describe('Sort and Rarity lists (site-styled, 29/11)', () => {
  test('mouse: opens a themed list with gems, picks an option, closes; a click outside closes without change', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openEditor(page, '/edit/full');
    const rarity = page.getByRole('combobox', { name: 'Filter by rarity' });
    await expect(rarity).toHaveAttribute('aria-expanded', 'false');
    await rarity.click();
    const list = page.getByRole('listbox', { name: 'Filter by rarity' });
    await expect(list).toBeVisible();
    await expect(list.getByRole('option', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
    await expect(list.locator('img.los-select-gem')).toHaveCount(6);
    // Thème sombre : le panneau prend la surface du thème (#0F1C30), jamais la liste système blanche.
    expect(await list.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(15, 28, 48)');
    await list.getByRole('option', { name: 'Mythic' }).click();
    await expect(list).toBeHidden();
    await expect(rarity).toContainText('Mythic');
    await expect(rarity).toBeFocused();

    await page.getByRole('combobox', { name: 'Sort unranked cards' }).click();
    await page.locator('.los-tier').first().click({ position: { x: 5, y: 5 }, force: true });
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(page.getByRole('combobox', { name: 'Sort unranked cards' })).toContainText('A → Z');
  });

  test('keyboard: arrows, Home/End, typeahead, Enter picks, Escape keeps the value; ARIA combobox pattern; axe', async ({ page }) => {
    await openEditor(page, '/edit/full');
    const sort = page.getByRole('combobox', { name: 'Sort unranked cards' });
    await sort.focus();
    await page.keyboard.press('ArrowDown');
    await expect(sort).toHaveAttribute('aria-expanded', 'true');
    const active = () => sort.evaluate((el) => document.getElementById(el.getAttribute('aria-activedescendant') ?? '')?.textContent.trim());
    expect(await active()).toBe('A → Z');
    await page.keyboard.press('ArrowDown');
    expect(await active()).toBe('Z → A');
    await page.keyboard.press('End');
    expect(await active()).toBe('Release date: oldest first');
    expect(await axeBlocking(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(sort).toHaveAttribute('aria-expanded', 'false');
    await expect(sort).toContainText('A → Z');

    // Saisie d'une lettre : « s » ouvre la liste sur la première option qui commence par « s ».
    await page.keyboard.press('s');
    expect(await active()).toBe('Skin name');
    await page.keyboard.press('Enter');
    await expect(sort).toContainText('Skin name');
    await expect(sort).toHaveAttribute('aria-expanded', 'false');
  });
});

test.describe('Reissue year (29/11)', () => {
  test('a reissue shows its year on the art; the visible name drops it, the accessible name and the tooltip keep it', async ({ page }) => {
    await openEditor(page, '/edit/single/Kaisa');
    const card = page.locator('[data-card-key="145039"]');
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator('.los-card-year')).toHaveAttribute('data-year', '2022');
    expect(await card.locator('.los-card-year').evaluate((el) => getComputedStyle(el, '::after').content)).toBe('"2022"');
    await expect(card.locator('.los-card-name')).toHaveText("Prestige K/DA Kai'Sa");
    await expect(card).toHaveAccessibleName(/^Prestige K\/DA Kai'Sa, Mythic, 2022 edition, /);
    // L'original (2019) n'a pas de pastille.
    await expect(page.locator('[data-card-key="145015"] .los-card-year')).toHaveCount(0);
  });
});

test.describe('Best: Reset skins (29/11)', () => {
  const SWAIN = 50;
  const swain = (page: Page) => page.locator(`[data-card-key="${SWAIN}"]`);
  const resetSkins = (page: Page) => page.getByRole('button', { name: 'Reset skins' });

  test('asks first, puts every base skin back, keeps the ranks, and Undo restores @smoke', async ({ page }) => {
    await openEditor(page, '/edit/best');
    // Rien de choisi : le bouton explique au lieu d'ouvrir.
    await expect(resetSkins(page)).toHaveAttribute('aria-disabled', 'true');
    await resetSkins(page).click({ force: true });
    await expect(page.locator('.los-toast')).toContainText('Every champion already shows its base skin.');

    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('swain');
    await swain(page).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Hextech Swain/ }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(swain(page)).toHaveAccessibleName(/^Swain, Hextech Swain, Mythic/);

    // Annuler : rien ne change.
    await resetSkins(page).click();
    const confirm = page.getByRole('alertdialog', { name: 'Reset every skin to base?' });
    await expect(confirm).toContainText('1 champion shows a chosen skin.');
    expect(await axeBlocking(page)).toEqual([]);
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toBeHidden();
    await expect(resetSkins(page)).toBeFocused();
    await expect(swain(page)).toHaveAccessibleName(/^Swain, Hextech Swain/);

    // Confirmer : skin de base, toast avec Undo.
    await resetSkins(page).click();
    await confirm.getByRole('button', { name: 'Reset skins' }).click();
    await expect(swain(page)).toHaveAccessibleName(/^Swain, Base skin/);
    await expect(page.locator('.los-toast')).toContainText('1 champion is back to the base skin. Ranks are unchanged.');
    await page.locator('.los-toast').getByRole('button', { name: 'Undo' }).click();
    await expect(swain(page)).toHaveAccessibleName(/^Swain, Hextech Swain/);
  });

  test('only in Best Skin per Champion', async ({ page }) => {
    await openEditor(page, '/edit/full');
    await expect(resetSkins(page)).toHaveCount(0);
  });
});
