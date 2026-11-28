// T13 étape 3 — Régression visuelle : chaque vue du canvas (support/views.ts), à 1440 ou 360 px selon la
// maquette, dans son thème. Illustrations bouchonnées (fixture `stubImages`) : on compare la mise en page,
// la typographie, les couleurs et les états, jamais l'image d'un skin. La conformité à la maquette elle-même
// est relue avec `pnpm recette:visual` (reports/recette-visuelle.md).
// Mettre à jour après un changement voulu : `pnpm e2e visual --update-snapshots`, puis relire les images.
/// <reference lib="dom" />
import { expect, test } from './support/index.ts';
import { VIEWS } from './support/views.ts';

for (const view of VIEWS) {
  if (view.setup === false) continue;
  const setup = view.setup;
  const id = `${String(view.mockup).padStart(2, '0')}-${view.theme}-${view.width}`;
  test(`canvas ${id} — ${view.title}`, async ({ page }, info) => {
    test.skip(info.project.name !== (view.width === 1440 ? 'desktop-1440' : 'mobile-360'), `${view.width} px view`);
    await page.setViewportSize({ width: view.width, height: view.height });
    await page.emulateMedia({ colorScheme: view.theme, reducedMotion: 'reduce' });
    await setup(page);
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() =>
      [...document.images].every((img) => img.complete || !img.checkVisibility() || img.getBoundingClientRect().top > innerHeight),
    );
    await expect(page).toHaveScreenshot(`${id}.png`, { animations: 'disabled', caret: 'hide' });
  });
}
