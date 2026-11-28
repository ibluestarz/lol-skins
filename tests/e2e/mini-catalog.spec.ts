// T13 — E9 (docs/recette.md) : mini-catalogue, seuil de 6 champions, K/DA épinglé, union sans doublon.
// Le calcul du seuil (`listed`) est vérifié à la construction du catalogue (scripts/catalog/families.test.ts) ;
// ici, on prouve que l'interface n'affiche que les familles proposées et que l'union, le compteur et le
// brouillon ne dépendent pas de l'ordre de sélection.
import { miniCatalog, MINI, serveCatalog } from './support/catalog.ts';
import { expect, keysIn, pick, poolCards, selectorCounter, selectorCta, showAll, test, unranked } from './support/index.ts';

const { catalog, expected } = miniCatalog();

test.beforeEach(async ({ page }) => {
  await serveCatalog(page, catalog, 'e9e9e9e9e9e9e9e9');
});

test.describe('E9 — skin line threshold and pinned K/DA', () => {
  test('the fixture is what the scenario describes', () => {
    const fam = (id: string) => catalog.families.find((f) => f.id === id);
    expect(fam(MINI.alpha.id)).toMatchObject({ championCount: 5, skinCount: 12, listed: false });
    expect(fam(MINI.beta.id)).toMatchObject({ championCount: 6, listed: true });
    expect(fam(MINI.kda.id)).toMatchObject({ championCount: 5, pinned: true, listed: true });
    expect(expected.union).toBe(expected.beta.length + expected.kda.length - 1);
  });

  test('A is hidden, B and K/DA are listed; B + K/DA gives the same cards, counter and draft in both orders', async ({ page }) => {
    await page.goto('/select/lines');
    await expect(page.getByText('2 skin lines', { exact: true })).toBeAttached();
    await expect(page.getByRole('checkbox')).toHaveCount(2);
    await expect(page.getByRole('checkbox', { name: /^Alpha Line/ })).toHaveCount(0);
    await page.getByRole('searchbox').fill('alpha');
    await expect(page.getByText('No matching results.')).toBeVisible();
    await page.getByRole('searchbox').fill('');

    // Ordre 1 : B puis K/DA.
    await pick(page, 'beta', /^Beta Line 6 champions · 6 skins/);
    await pick(page, 'kda', new RegExp(`^K/DA 5 champions · ${expected.kda.length} skins`));
    const count = `${expected.union} skins across 2 skin lines`;
    await expect(selectorCounter(page)).toHaveText(count);
    await expect(page).toHaveURL('/select/lines?scope=beta-line+kda');
    await selectorCta(page).click();
    await expect(page).toHaveURL('/edit/lines/beta-line+kda');
    await expect(unranked(page)).toHaveText(`${expected.union} cards`);
    await showAll(page);
    const keys = (await keysIn(poolCards(page))).sort((a, b) => a - b);
    expect(keys).toEqual([...new Set([...expected.beta, ...expected.kda])].sort((a, b) => a - b));
    // Le skin partagé n'apparaît qu'une fois, avec ses deux gammes.
    await expect(page.locator(`[data-card-key="${MINI.shared}"]`)).toHaveCount(1);
    await expect(page.locator(`[data-card-key="${MINI.shared}"]`)).toHaveAccessibleName(/^Beta Line · K\/DA, /);
    // Un brouillon est créé pour cette clé (une carte classée suffit à le rendre visible à la réouverture).
    await poolCards(page).first().click();
    await page.getByRole('dialog').getByRole('button', { name: /^S \d+ cards?$/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Move here' }).click();
    const ranked = Number(await page.getByRole('list', { name: 'Tier S', exact: true }).getByRole('button').first().getAttribute('data-card-key'));

    // Ordre 2 : K/DA puis B, sur un sélecteur vide → même URL, même compteur, même brouillon.
    await page.goto('/select/lines');
    await pick(page, 'kda', /^K\/DA/);
    await pick(page, 'beta', /^Beta Line/);
    await expect(selectorCounter(page)).toHaveText(count);
    await expect(page).toHaveURL('/select/lines?scope=beta-line+kda');
    await expect(selectorCta(page)).toHaveText('Open tier list');
    await selectorCta(page).click();
    await expect(page).toHaveURL('/edit/lines/beta-line+kda');
    await expect.poll(() => keysIn(page.getByRole('list', { name: 'Tier S', exact: true }).getByRole('button'))).toEqual([ranked]);
    await expect(unranked(page)).toHaveText(`${expected.union - 1} cards`);
  });

  test('an Alpha URL typed by hand still opens: unlisted lines stay reachable for existing drafts', async ({ page }) => {
    await page.goto(`/edit/lines/${MINI.alpha.id}`);
    await expect(unranked(page)).toHaveText(`${expected.alpha.length} cards`);
  });
});
