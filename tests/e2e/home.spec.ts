// Les callbacks de page.evaluate s'exécutent dans le navigateur.
/// <reference lib="dom" />
import { axeBlocking, expect, type Page, test } from './support/index.ts';
import { LEGAL_JIBBER_JABBER_NOTICE, RIOT_NOTICE, SOURCE_CREDITS } from '../../src/legal.ts';
import { catalogTotals, publishedManifest } from './support/catalog.ts';

/** Totaux du catalogue servi (figé par défaut, réel avec E2E_CATALOG=live) : jamais en dur (T14). */
const TOTAL = catalogTotals();

/** Ordre de lecture attendu (grande carte, 2 × 2, bandeau) et destination de chaque carte. */
const CARDS = [
  { name: 'Best Skin per Champion', href: '/edit/best' },
  { name: 'Full Collection', href: '/edit/full' },
  { name: 'Skin Lines', href: '/select/lines' },
  { name: 'Single Champion', href: '/select/single' },
  { name: 'Selected Champions', href: '/select/multi' },
  { name: 'Skin Rarity', href: '/select/rarity' },
  { name: 'Emotes', href: '/edit/emotes' },
  { name: 'Summoner Icons', href: '/edit/icons' },
  { name: 'Items', href: '/edit/items' },
] as const;

function modeCards(page: Page) {
  return page.getByRole('navigation', { name: 'Tier list modes' }).getByRole('link');
}

test.describe('home', () => {
  test('renders the brand, the prompt and nine mode cards in reading order @smoke', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle('LoS - League Of Skins');
    // Même titre dans le HTML servi : l'onglet ne change pas pendant le chargement.
    expect(await (await page.request.get('/')).text()).toContain('<title>LoS - League Of Skins</title>');
    await expect(page.getByRole('heading', { level: 1, name: 'Choose a tier list' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'LEAGUE OF SKINS, back to home' })).toBeVisible();
    await expect(page.getByText(`${TOTAL.champions} champions · ${TOTAL.skins} skins · ${TOTAL.lines} skin lines`)).toBeVisible();

    const cards = modeCards(page);
    await expect(cards).toHaveCount(CARDS.length);
    for (const [i, card] of CARDS.entries()) {
      // Nom = texte visible : le titre d'abord, puis la phrase courte.
      await expect(cards.nth(i)).toHaveAccessibleName(new RegExp(`^${card.name} \\S`));
      await expect(cards.nth(i).locator('.los-mode-name')).toHaveText(card.name);
      await expect(cards.nth(i)).toHaveAttribute('href', card.href);
    }
    expect(errors).toEqual([]);
  });

  test('T14 step 7: the footer shows the catalog patch and when it was last updated', async ({ page }) => {
    const m = publishedManifest();
    const updated = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(m.syncedAt));
    await page.goto('/');
    await expect(page.locator('footer')).toContainText(`Catalog patch: ${m.version} · Last updated: ${updated}`);
  });

  test('every card is reachable with Tab and opens with Enter', async ({ page }) => {
    for (const card of CARDS) {
      await page.goto('/');
      await expect(modeCards(page)).toHaveCount(CARDS.length);
      // Depuis le début du document : lien d'évitement, logo, bascule de thème, puis les cartes dans l'ordre.
      let reached = false;
      for (let i = 0; i < 4 + CARDS.length && !reached; i++) {
        await page.keyboard.press('Tab');
        reached = await page.evaluate((href) => document.activeElement?.getAttribute('href') === href, card.href);
      }
      expect(reached, `Tab never reached ${card.name}`).toBe(true);
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(card.href);
      await expect(page.getByRole('heading', { level: 1, name: new RegExp(card.name) })).toBeAttached();
      await expect(page).toHaveTitle(`${card.name} — League of Skins`);
    }
  });

  test('tab order follows the visual order', async ({ page }) => {
    await page.goto('/');
    await expect(modeCards(page)).toHaveCount(CARDS.length);
    const order: string[] = [];
    for (let i = 0; i < 3 + CARDS.length; i++) {
      await page.keyboard.press('Tab');
      order.push(await page.evaluate(() => document.activeElement?.getAttribute('href') ?? document.activeElement?.getAttribute('aria-label') ?? ''));
    }
    // Lien d'évitement, logo (retour à l'accueil), bascule de thème, puis les neuf cartes.
    expect(order[0]).toBe('#main');
    expect(order[1]).toBe('/');
    expect(order[2]).toMatch(/^Switch to (dark|light) mode$/);
    expect(order.slice(3)).toEqual(CARDS.map((c) => c.href));
  });

  test('desktop layout: large Best card on the left, 2 × 2 on the right, Rarity banner, then Emotes, Summoner Icons and Items', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-1440', 'desktop layout only');
    await page.goto('/');
    // Mesurer après l'entrée décalée (.reveal, translateY) : en cours d'animation, deux cartes d'une même rangée diffèrent de quelques px.
    await expect(modeCards(page)).toHaveCount(CARDS.length);
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
    );
    const box = async (i: number) => {
      const b = await modeCards(page).nth(i).boundingBox();
      if (!b) throw new Error(`card ${i} is not visible`);
      return b;
    };
    const [best, full, lines, single, multi, rarity] = [await box(0), await box(1), await box(2), await box(3), await box(4), await box(5)];
    const [emotes, icons, items] = [await box(6), await box(7), await box(8)];

    expect(best.x).toBeLessThan(full.x);
    expect(best.width).toBeGreaterThan(full.width);
    expect(best.height).toBeGreaterThan(full.height * 1.8);
    expect(Math.abs(full.y - lines.y)).toBeLessThan(1);
    expect(Math.abs(single.y - multi.y)).toBeLessThan(1);
    expect(single.y).toBeGreaterThan(full.y);
    expect(rarity.y).toBeGreaterThan(best.y + best.height);
    expect(Math.abs(rarity.width - (lines.x + lines.width - best.x))).toBeLessThan(1);
    // T19, T22 : la dernière rangée suit les trois colonnes de la maquette.
    expect(emotes.y).toBeGreaterThan(rarity.y + rarity.height);
    expect(Math.abs(emotes.y - icons.y)).toBeLessThan(1);
    expect(Math.abs(icons.y - items.y)).toBeLessThan(1);
    expect(Math.abs(emotes.width - best.width)).toBeLessThan(1);
    expect(Math.abs(icons.x - full.x)).toBeLessThan(1);
    expect(Math.abs(items.x + items.width - (lines.x + lines.width))).toBeLessThan(1);
  });

  test('mobile layout: nine stacked 128 px cards, no horizontal scroll', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile-360', 'mobile layout only');
    await page.goto('/');
    const cards = modeCards(page);
    await expect(cards).toHaveCount(CARDS.length);
    let previousBottom = 0;
    for (let i = 0; i < CARDS.length; i++) {
      const box = await cards.nth(i).boundingBox();
      expect(box?.height).toBeCloseTo(128, 0);
      expect(box?.y).toBeGreaterThan(previousBottom);
      previousBottom = (box?.y ?? 0) + (box?.height ?? 0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  // T21 (retour du 04/12) : le visage de chaque illustration reste dans la carte et, sur téléphone, à droite du texte.
  // Le bandeau Skin Rarity, sans zoom depuis le retour du 05/12, garde le visage où l'illustration le met (≈ 55 %).
  test('every illustration keeps the face in the card, clear of the text on low cards', async ({ page }) => {
    await page.goto('/');
    const subjects = await import('../../src/home/modes.ts').then((m) => new Map(m.MODES.filter((x) => x.subject).map((x) => [x.id, x.subject])));
    for (const [id, subject] of subjects) {
      const card = page.locator(`.los-mode[data-mode="${id}"]`);
      const img = card.locator('img.los-img');
      await expect(img).toHaveAttribute('style', /object-fit: fill/);
      const r = await card.evaluate((el) => {
        const c = el.getBoundingClientRect();
        const i = el.querySelector('img')?.getBoundingClientRect();
        // Repère : l'intérieur de la bordure de 1 px, où l'image est posée.
        return { cw: el.clientWidth, ch: el.clientHeight, l: (i?.left ?? 0) - c.left - el.clientLeft, t: (i?.top ?? 0) - c.top - el.clientTop, w: i?.width ?? 0, h: i?.height ?? 0 };
      });
      const fx = r.l + (subject?.x ?? 0) * r.w;
      const fy = r.t + (subject?.y ?? 0) * r.h;
      expect(fx, id).toBeGreaterThan(r.cw * 0.06);
      expect(fx, id).toBeLessThan(r.cw * 0.94);
      expect(fy, id).toBeGreaterThan(r.ch * 0.06);
      expect(fy, id).toBeLessThan(r.ch * 0.94);
      if (r.ch <= 160) expect(fx, id).toBeGreaterThan(r.cw * (r.cw < 600 ? 0.58 : 0.45));
      // Jamais de bord vide.
      expect(r.l).toBeLessThanOrEqual(0.5);
      expect(r.t).toBeLessThanOrEqual(0.5);
      expect(r.l + r.w).toBeGreaterThanOrEqual(r.cw - 0.5);
      expect(r.t + r.h).toBeGreaterThanOrEqual(r.ch - 0.5);
    }
  });

  test('has English metadata for search and sharing', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /^Build tier lists of League of Legends skins/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'League of Skins — Skin tier lists');
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /\S/);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'League of Skins');
  });
});

test.describe('every page', () => {
  for (const path of ['/', '/select/lines', '/edit/full', '/about', '/does-not-exist']) {
    test(`${path} shows the Riot notices and source credits verbatim`, async ({ page }) => {
      await page.goto(path);
      const footer = page.getByRole('contentinfo');
      for (const text of [RIOT_NOTICE, LEGAL_JIBBER_JABBER_NOTICE, SOURCE_CREDITS]) {
        await expect(footer.getByText(text, { exact: true })).toBeVisible();
      }
    });

    test(`${path} has no non-English text`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
      // Garde-fou simple : aucun caractère accentué du français dans l'interface. Les noms propres du
      // catalogue Riot (« La Ilusión ») portent translate="no" et sont exclus : seul le texte de l'UI est contrôlé.
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      const uiText = await page.evaluate(() => {
        const copy = document.body.cloneNode(true) as HTMLElement;
        for (const el of copy.querySelectorAll('[translate="no"], script, style')) el.remove();
        return copy.textContent;
      });
      expect(uiText).not.toMatch(/[àâäçéèêëîïôöûùüÿœæ]/i);
    });

    for (const theme of ['dark', 'light'] as const) {
      test(`${path} has no serious accessibility violations (${theme})`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
        const blocking = await axeBlocking(page);
        expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
      });
    }
  }
});

test.describe('routes', () => {
  test('the brand in the header goes back home', async ({ page }) => {
    await page.goto('/edit/best');
    await expect(page.locator('.los-crumb')).toHaveText('Best Skin per Champion');
    await page.getByRole('link', { name: 'LEAGUE OF SKINS, back to home' }).click();
    await expect(page).toHaveURL('/');
    await expect(modeCards(page)).toHaveCount(CARDS.length);
  });

  test('moves focus to the main content after navigation', async ({ page }) => {
    await page.goto('/');
    await modeCards(page).first().click();
    await expect(page.locator('main')).toBeFocused();
  });

  test('a scoped mode opened without a scope goes to its selector', async ({ page }) => {
    await page.goto('/edit/lines');
    await expect(page).toHaveURL('/select/lines');
  });

  test('unknown modes and pages show "Page not found"', async ({ page }) => {
    for (const path of ['/select/full', '/select/nope', '/edit/best/extra', '/nope']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'All tier lists' })).toHaveAttribute('href', '/');
    }
  });
});
