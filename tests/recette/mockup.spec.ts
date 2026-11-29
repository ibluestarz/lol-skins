// T13 étape 3 — Comparaison maquette / application, vue par vue (`pnpm recette:visual`, hors `pnpm check`).
// Pour chaque vue du canvas : capture de la maquette, capture de l'application dans le même état (vraies images
// Data Dragon, réseau requis), puis planche côte à côte dans reports/recette-visuelle/ (non versionnée).
// Le verdict de chaque vue est consigné dans reports/recette-visuelle.md.
/// <reference lib="dom" />
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { LIVE_CATALOG, serveFrozenCatalog } from '../e2e/support/catalog.ts';
import { VIEWS } from '../e2e/support/views.ts';
import { unpackMockup } from './mockup.ts';

const OUT = new URL('../../reports/recette-visuelle/', import.meta.url).pathname;
const views = unpackMockup(join(OUT, 'mockup-html'));

for (const view of VIEWS) {
  const name = `${String(view.mockup).padStart(2, '0')} — ${view.title}`;
  test(name, async ({ browser }) => {
    test.skip(view.setup === false, view.reason ?? '');
    if (view.setup === false) return;
    const mock = views[view.mockup];
    if (mock?.title !== view.title) throw new Error(`canvas view ${view.mockup} is “${mock?.title ?? '?'}”, expected “${view.title}”`);
    const size = { width: view.width, height: view.height };
    const stem = join(OUT, String(view.mockup).padStart(2, '0'));
    mkdirSync(OUT, { recursive: true });

    const m = await browser.newPage({ viewport: size });
    await m.goto(`file://${mock.file}`);
    await m.waitForLoadState('networkidle');
    await m.waitForFunction(() => [...document.images].every((img) => img.complete || !img.checkVisibility({ contentVisibilityAuto: true }) || img.getBoundingClientRect().top > innerHeight), undefined, { timeout: 30_000 });
    await m.screenshot({ path: `${stem}-mockup.png` });
    await m.close();

    const context = await browser.newContext({
      viewport: size,
      colorScheme: view.theme,
      reducedMotion: 'reduce',
      ...(view.width === 360 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : {}),
    });
    const page = await context.newPage();
    // Même catalogue que les vues (figé, T14), sauf `E2E_CATALOG=live`.
    if (!LIVE_CATALOG) await serveFrozenCatalog(page);
    await view.setup(page);
    await page.mouse.move(0, 0);
    await page.waitForFunction(() => [...document.images].every((img) => img.complete || !img.checkVisibility({ contentVisibilityAuto: true }) || img.getBoundingClientRect().top > innerHeight), undefined, { timeout: 30_000 });
    await page.screenshot({ path: `${stem}-app.png` });
    await context.close();

    // Planche : maquette à gauche, application à droite.
    const sheet = await browser.newPage({ viewport: { width: view.width * 2 + 24, height: view.height + 40 } });
    const sheetHtml = `${stem}-side-by-side.html`;
    writeFileSync(
      sheetHtml,
      `<body style="margin:0;background:#888;font:14px sans-serif;display:flex;gap:24px">
        <figure style="margin:0"><figcaption>Mockup</figcaption><img src="${stem}-mockup.png"></figure>
        <figure style="margin:0"><figcaption>App</figcaption><img src="${stem}-app.png"></figure></body>`,
    );
    await sheet.goto(`file://${sheetHtml}`);
    await sheet.screenshot({ path: `${stem}-side-by-side.png`, fullPage: true });
    await sheet.close();
  });
}
