// T13 — Ce que lit un lecteur d'écran : arbre d'accessibilité figé (rôles, noms, états) des vues clés.
// Relais automatique de VoiceOver et NVDA (la recette sur appareils reste à faire, docs/recette.md §2) :
// toute modification d'un nom, d'un rôle ou d'une annonce fait échouer ce test et doit être relue.
// Mettre à jour après un changement voulu : `pnpm e2e aria --update-snapshots`.
import { cardOf, dialog, expect, moveWithDialog, openEditor, poolCards, poolSearch, test } from './support/index.ts';

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'same tree on mobile; one reference is enough');
});

test('board: tiers, cards and live region after a move', async ({ page }) => {
  await openEditor(page, '/edit/single/Fizz');
  await moveWithDialog(page, cardOf(page, 105000), 'S');
  await moveWithDialog(page, cardOf(page, 105001), 'S', 'first');
  await expect(page.getByRole('list', { name: 'Tiers', exact: true })).toMatchAriaSnapshot({ name: 'board.aria.yml' });
  await expect(page.locator('.los-sr[aria-live]')).toHaveText(/moved to tier S, position 1 of 2/);
});

test('Move to… dialog', async ({ page }) => {
  await openEditor(page, '/edit/single/Fizz');
  await cardOf(page, 105000).click();
  await expect(dialog(page)).toMatchAriaSnapshot({ name: 'move-dialog.aria.yml' });
});

test('skin picker', async ({ page }) => {
  await openEditor(page, '/edit/best');
  await poolSearch(page).fill('swain');
  await poolCards(page).first().click();
  await expect(dialog(page)).toMatchAriaSnapshot({ name: 'skin-picker.aria.yml' });
});

test('home: mode navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Tier list modes' })).toMatchAriaSnapshot({ name: 'home-modes.aria.yml' });
});
