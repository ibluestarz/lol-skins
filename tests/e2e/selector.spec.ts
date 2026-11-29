// T09 — Sélecteurs, périmètre dans l'URL, barre de la réserve.
// Numérotation de docs/recette.md §1 :
// E3 : Selected Champions (Swain + Fizz, recherche sans effet sur les rangs, retrait puis restauration).
// E4 : Single Champion (Fizz → Swain → Fizz) et Skin Lines (Star Guardian + PROJECT, sans doublon, badges de gamme).
// E12 : Skin Rarity (Mythic, ajout puis retrait d'Ultimate). E13 : tri Rarity de la réserve.
/// <reference lib="dom" />
import {
  axeBlocking,
  choose,
  expect,
  keysIn,
  moveWithDialog as moveTo,
  optionsOf,
  type Page,
  pick,
  poolCards,
  scopeBar as scope,
  selectorCounter as counter,
  selectorCta as cta,
  showAll,
  test,
  tierCards,
  unranked,
} from './support/index.ts';
import { catalogTotals, publishedCatalog, publishedManifest } from './support/catalog.ts';

/** Totaux du catalogue servi (jamais en dur, T14). */
const TOTAL = catalogTotals();

/** Comptes par rareté du catalogue servi (parcours @smoke : aussi contre le catalogue réel, T14). */
const byRarity = (id: string) => publishedCatalog().skins.filter((x) => x.rarityId === id).length;
const MYTHIC = byRarity('mythic');
const skinsOf = (championId: number) => publishedCatalog().skins.filter((x) => x.championId === championId).length;
const SWAIN_N = skinsOf(50);
const FIZZ_N = skinsOf(105);
const ULTIMATE = byRarity('ultimate');
const groupHeadings = (page: Page) => page.locator('.los-group > span:not(.los-count-pill)');

test.describe('E4 — Skin Lines', () => {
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
      await choose(page, 'Sort unranked cards', 'Rarity');
      await expect(groupHeadings(page).first()).toBeVisible();
      expect(await axeBlocking(page)).toEqual([]);
    });
  }
});

test.describe('E6 — skin line source unavailable at sync time (T14)', () => {
  /** Catalogue publié par une synchro dont skinlines.json répondait 503 : dernière table vérifiée, datée. */
  async function fallbackManifest(page: Page) {
    const m = publishedManifest();
    await page.route('**/catalog/current.json', (route) =>
      route.fulfill({ json: { ...m, familiesCoverage: { ...m.familiesCoverage, namesVerified: false, mapValidatedAt: '2026-11-27' } } }),
    );
  }
  const BANNER = 'Skin line source unavailable. Using the last verified mapping from 27 Nov 2026. Other tier lists are not affected.';

  test('Skin Lines shows the fallback banner with the mapping date; the list stays usable', async ({ page }) => {
    await fallbackManifest(page);
    await page.goto('/select/lines?scope=project+star-guardian');
    const banner = page.getByRole('status').filter({ hasText: 'Skin line source unavailable' });
    await expect(banner).toHaveText(BANNER);
    await expect(page.getByRole('checkbox', { name: /^Star Guardian/ })).toBeChecked();
    await expect(counter(page)).toHaveText('72 skins across 2 skin lines');
    expect(await axeBlocking(page)).toEqual([]);
    await cta(page).click();
    await expect(page).toHaveURL('/edit/lines/project+star-guardian');
  });

  test('other selectors and a verified catalog show no banner', async ({ page }) => {
    await fallbackManifest(page);
    await page.goto('/select/multi');
    await expect(page.getByRole('checkbox').first()).toBeVisible();
    await expect(page.getByText('Skin line source unavailable')).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const fresh = await page.context().newPage();
    await fresh.goto('/select/lines');
    await expect(fresh.getByRole('checkbox').first()).toBeVisible();
    await expect(fresh.getByText('Skin line source unavailable')).toHaveCount(0);
  });
});

test.describe('E3 / E4 — Selected and Single Champions', () => {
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

  test('E4 — Single: work on Fizz survives a switch to Swain and back', async ({ page }) => {
    await page.goto('/edit/single/Fizz');
    await expect(poolCards(page).first()).toBeVisible();
    await moveTo(page, poolCards(page).first(), 'S');
    await moveTo(page, poolCards(page).first(), 'S');
    const s = await keysIn(tierCards(page, 'S'));

    await scope(page).getByRole('link', { name: 'Change champion' }).click();
    await expect(page).toHaveURL('/select/single?scope=Fizz');
    await pick(page, 'swain', /^Swain 11 skins/);
    await cta(page).click();
    await expect(page).toHaveURL('/edit/single/Swain');
    await expect(unranked(page)).toHaveText('11 cards');
    // Uniquement des skins de Swain, et aucun rang repris de Fizz.
    for (const key of await keysIn(page.locator('[data-card-key]'))) expect(Math.floor(key / 1000)).toBe(50);

    await scope(page).getByRole('link', { name: 'Change champion' }).click();
    await pick(page, 'fizz', /^Fizz 14 skins/);
    await expect(cta(page)).toHaveText('Open tier list');
    await cta(page).click();
    await expect(page).toHaveURL('/edit/single/Fizz');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual(s);
    await expect(unranked(page)).toHaveText('12 cards');
  });

  test('Swain + Fizz: search never moves ranked cards; removing Fizz then adding it back restores the draft @smoke', async ({ page }) => {
    await page.goto('/select/multi');
    await pick(page, 'swain', new RegExp(`^Swain ${SWAIN_N} skins`));
    await expect(page.getByText('One champion opens a Single Champion list. Add another to compare.')).toBeVisible();
    await pick(page, 'fizz', new RegExp(`^Fizz ${FIZZ_N} skins`));
    await expect(counter(page)).toHaveText(`${SWAIN_N + FIZZ_N} skins from 2 champions`);
    await cta(page).click();
    await expect(page).toHaveURL('/edit/multi/Fizz+Swain');
    await expect(page.getByRole('heading', { level: 1, name: 'Fizz + Swain' })).toBeAttached();

    // Deux cartes Swain en S, une carte Fizz en A.
    const search = page.getByRole('searchbox', { name: 'Search unranked cards' });
    await search.fill('swain');
    await expect(poolCards(page)).toHaveCount(SWAIN_N);
    await moveTo(page, poolCards(page).first(), 'S');
    await moveTo(page, poolCards(page).first(), 'S');
    await search.fill('fizz');
    await expect(poolCards(page)).toHaveCount(FIZZ_N);
    await moveTo(page, poolCards(page).first(), 'A');
    const s = await keysIn(tierCards(page, 'S'));
    const a = await keysIn(tierCards(page, 'A'));
    expect(s.every((k) => Math.floor(k / 1000) === 50)).toBe(true);

    // La recherche « Fizz » ne touche ni les rangs, ni l'URL, ni le périmètre.
    await expect(poolCards(page)).toHaveCount(FIZZ_N - 1);
    expect(await keysIn(tierCards(page, 'S'))).toEqual(s);
    await expect(page).toHaveURL('/edit/multi/Fizz+Swain');
    await expect(scope(page).locator('.los-chip')).toHaveText(['Fizz', 'Swain']);

    // Retirer Fizz : brouillon voisin Swain, rangs Swain repris.
    await scope(page).getByRole('button', { name: 'Remove Fizz from this tier list' }).click();
    await expect(page).toHaveURL('/edit/single/Swain');
    await expect(page.locator('.los-toast').filter({ hasText: 'Removed Fizz · 2 ranked cards kept' })).toBeVisible();
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual(s);
    await expect(tierCards(page, 'A')).toHaveCount(0);
    // Filtres temporaires : la recherche repart de zéro dans un autre brouillon.
    await expect(page.getByRole('searchbox', { name: 'Search unranked cards' })).toHaveValue('');

    // Réajouter Fizz : le brouillon Swain + Fizz revient tel quel.
    await scope(page).getByRole('link', { name: 'Add champions' }).click();
    await expect(page).toHaveURL('/select/multi?scope=Swain');
    await expect(page.getByRole('list', { name: 'Selected' }).getByRole('listitem')).toHaveText(['Swain']);
    await pick(page, 'fizz', new RegExp(`^Fizz ${FIZZ_N} skins`));
    await expect(cta(page)).toHaveText('Open tier list');
    await cta(page).click();
    await expect(page).toHaveURL('/edit/multi/Fizz+Swain');
    // Après une transition de vue : on attend le nouveau tableau.
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual(s);
    await expect.poll(() => keysIn(tierCards(page, 'A'))).toEqual(a);
  });

  test('Group by champion, No matching results and Clear filters', async ({ page }) => {
    await page.goto('/edit/multi/Fizz+Swain');
    await page.getByRole('checkbox', { name: 'Group by champion' }).check();
    await expect(groupHeadings(page)).toHaveText(['Fizz', 'Swain']);
    await choose(page, 'Sort unranked cards', 'Rarity');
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

test.describe('E12 / E13 — Skin Rarity and the Rarity sort', () => {
  test('Mythic: exactly the 173 Mythic skins, no base skin', async ({ page }) => {
    await page.goto('/select/rarity');
    await expect(page.getByRole('checkbox')).toHaveCount(8);
    await page.getByRole('checkbox', { name: /^Mythic/ }).check();
    await expect(counter(page)).toHaveText('173 skins across 1 rarity');
    await cta(page).click();
    await expect(page).toHaveURL('/edit/rarity/mythic');
    await expect(unranked(page)).toHaveText('173 cards');
    // Filtre de rareté de la maquette : toutes les raretés, puis les bases.
    expect(await optionsOf(page, 'Filter by rarity')).toEqual([
      'All', 'Transcendent', 'Exalted', 'Ultimate', 'Mythic', 'Legendary', 'Epic', 'Rare', 'Standard', 'Base skins',
    ]);
    for (const name of await poolCards(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''))) {
      // Une réédition ajoute « , 2022 edition » (année après le texte visible, WCAG 2.5.3).
      expect(name).toMatch(/, Mythic, (\d{4} edition, )?Unranked$/);
    }
  });

  test('E12 — Mythic, then + Ultimate (union), then − Ultimate (back to the Mythic draft) @smoke', async ({ page }) => {
    await page.goto('/select/rarity');
    await page.getByRole('checkbox', { name: /^Mythic/ }).check();
    await cta(page).click();
    await expect(page).toHaveURL('/edit/rarity/mythic');
    await moveTo(page, poolCards(page).first(), 'S');
    const s = await keysIn(tierCards(page, 'S'));
    await expect(unranked(page)).toHaveText(`${MYTHIC - 1} cards`);

    await scope(page).getByRole('link', { name: 'Edit rarities' }).click();
    await expect(page).toHaveURL('/select/rarity?scope=mythic');
    await page.getByRole('checkbox', { name: /^Ultimate/ }).check();
    await expect(counter(page)).toHaveText(`${MYTHIC + ULTIMATE} skins across 2 rarities`);
    await cta(page).click();
    await expect(page).toHaveURL('/edit/rarity/mythic+ultimate');
    // Union : Mythic + Ultimate, la carte classée est reprise (première ouverture d'une sélection inédite).
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual(s);
    await expect(page.locator('.los-toast')).toContainText('New selection: your tiers and shared placements were carried over.');
    await expect(unranked(page)).toHaveText(`${MYTHIC + ULTIMATE - 1} cards`);
    await showAll(page);
    const names = await page.locator('[data-card-key]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    expect(names).toHaveLength(MYTHIC + ULTIMATE);
    for (const name of names) expect(name).toMatch(/, (Mythic|Ultimate), (\d{4} edition, )?(Unranked|tier S, position 1 of 1)$/);

    await scope(page).getByRole('button', { name: 'Remove Ultimate from this tier list' }).click();
    await expect(page).toHaveURL('/edit/rarity/mythic');
    await expect(page.locator('.los-toast').filter({ hasText: 'Removed Ultimate' })).toContainText('opened your');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual(s);
    await expect(unranked(page)).toHaveText(`${MYTHIC - 1} cards`);
  });

  test('Full + Rarity sort: Transcendent first, Base skins last, ranks untouched', async ({ page }) => {
    await page.goto('/edit/full');
    await expect(poolCards(page).first()).toBeVisible();
    await moveTo(page, poolCards(page).first(), 'S');
    await moveTo(page, poolCards(page).nth(3), 'S');
    const s = await keysIn(tierCards(page, 'S'));

    await choose(page, 'Sort unranked cards', 'Rarity');
    await expect(groupHeadings(page)).toHaveText(['Transcendent', 'Exalted', 'Ultimate', 'Mythic']);
    expect(await keysIn(tierCards(page, 'S'))).toEqual(s);

    // Les groupes suivent l'ordre du §4 jusqu'aux bases, en dernier (vu sur un champion).
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('swain');
    await expect(groupHeadings(page)).toHaveText(['Mythic', 'Epic', 'Standard', 'Base skins']);

    // La rareté est cherchable (« mythic » : 173 Mythic + « Mythic Cassiopeia », Standard, par son nom).
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('mythic');
    await expect(page.locator('.los-result')).toHaveText(`174 of ${TOTAL.skins - 2} shown`);

    // Filtre de rareté (design.md).
    await page.getByRole('searchbox', { name: 'Search unranked cards' }).fill('');
    await choose(page, 'Filter by rarity', 'Base skins');
    await expect(groupHeadings(page)).toHaveText(['Base skins']);
    expect(await keysIn(tierCards(page, 'S'))).toEqual(s);
  });
});
