// T13 — Outils partagés des tests de bout en bout : fixture (images bouchonnées), sélecteurs, actions, audit axe.
// Les callbacks de page.evaluate et waitForFunction s'exécutent dans le navigateur.
/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { LIVE_CATALOG, serveFrozenCatalog } from './catalog.ts';

export { expect };
export type { Locator, Page };

export const STORE_KEY = 'league-of-skins:v1';
export const THEME_KEY = 'league-of-skins:theme';

/**
 * Illustration de remplacement : un dégradé SVG fixe, sans texte. Les illustrations (Data Dragon) sont
 * liées en direct (docs/policy.md Q1). Les bouchonner rend la CI indépendante du réseau, et les captures
 * de référence stables : seule la mise en page est comparée, jamais l'image d'un skin.
 */
const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="308" height="560" viewBox="0 0 308 560" preserveAspectRatio="none">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3B5A7A"/><stop offset=".55" stop-color="#7A6A8E"/><stop offset="1" stop-color="#C9A27A"/></linearGradient></defs>
<rect width="308" height="560" fill="url(#g)"/><circle cx="154" cy="150" r="64" fill="#F0E6D2" fill-opacity=".35"/></svg>`;

// Objets (T22) : icônes Data Dragon versionnées (`cdn/<version>/img/item/…`).
export const IMAGE_HOSTS = ['https://ddragon.leagueoflegends.com/cdn/img/**', 'https://ddragon.leagueoflegends.com/cdn/*/img/item/**', 'https://raw.communitydragon.org/**'] as const;

interface Fixtures {
  /** Bouchonne les illustrations distantes (activé par défaut). `test.use({ stubImages: false })` pour le vrai réseau. */
  stubImages: boolean;
  /** Sert le catalogue figé de `tests/fixtures/` (activé sauf `E2E_CATALOG=live`, T14). */
  frozenCatalog: boolean;
}

export const test = base.extend<Fixtures>({
  stubImages: [true, { option: true }],
  frozenCatalog: [!LIVE_CATALOG, { option: true }],
  page: async ({ page, stubImages, frozenCatalog }, use) => {
    if (frozenCatalog) await serveFrozenCatalog(page);
    if (stubImages) {
      for (const host of IMAGE_HOSTS) {
        await page.route(host, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER_SVG }));
      }
    }
    await use(page);
  },
});

// ——— Sélecteurs ———

export const tierList = (page: Page, label: string) => page.getByRole('list', { name: `Tier ${label}`, exact: true });
export const tierCards = (page: Page, label: string) => tierList(page, label).getByRole('button');
export const poolList = (page: Page) => page.getByRole('list', { name: /^Unranked/ });
export const poolCards = (page: Page) => poolList(page).getByRole('button');
export const cardOf = (page: Page, key: number) => page.locator(`[data-card-key="${key}"]`);
export const dialog = (page: Page) => page.getByRole('dialog');
export const alertdialog = (page: Page) => page.getByRole('alertdialog');
/** Le toast vit dans un conteneur role=status de taille nulle : on vise la carte visible. */
export const toast = (page: Page) => page.locator('.los-toast');
export const saveStatus = (page: Page) => page.locator('.los-save');
/** Compteur de la réserve (pastille à côté du titre « Unranked »). */
export const unranked = (page: Page) => page.locator('.los-pool-title .los-count-pill');
export const announcer = (page: Page) => page.locator('.los-sr[aria-live]');
export const poolSearch = (page: Page) => page.getByRole('searchbox', { name: 'Search unranked cards' });
export const scopeBar = (page: Page) => page.getByRole('group', { name: 'Tier list scope' });
export const selectorCounter = (page: Page) => page.locator('.los-count');
export const selectorCta = (page: Page) => page.getByRole('button', { name: /^(Create|Open) tier list$/ });
export const brandLink = (page: Page) => page.getByRole('link', { name: 'LEAGUE OF SKINS, back to home', exact: true });

export const keyOf = async (card: Locator) => Number(await card.getAttribute('data-card-key'));
export const keysIn = async (list: Locator) => list.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-card-key'))));

// ——— Actions ———

/** Ouvre un éditeur et attend la première carte. */
export async function openEditor(page: Page, path = '/edit/full') {
  await page.goto(path);
  await expect(page.locator('[data-card-key]').first()).toBeVisible();
}

/** « Move to… » : rang (`Unranked` = « Back to Unranked »), puis position (`last` par défaut), puis validation. */
export async function moveWithDialog(page: Page, card: Locator, tier: string, position: 'first' | 'last' = 'last') {
  await card.click();
  await expect(dialog(page)).toBeVisible();
  if (tier === 'Unranked') {
    await dialog(page).getByRole('button', { name: 'Back to Unranked' }).click();
  } else {
    await dialog(page).getByRole('button', { name: new RegExp(`^${tier} \\d+ cards?$`) }).click();
    // Un autre rang propose déjà la dernière place ; « First position » est désactivé (aria-disabled) quand on y est déjà.
    const first = dialog(page).getByRole('button', { name: 'First position' });
    if (position === 'first' && (await first.getAttribute('aria-disabled')) === null) await first.click();
    await dialog(page).getByRole('button', { name: 'Move here' }).click();
  }
  await expect(dialog(page)).toBeHidden();
}

/** Classe la première carte de la réserve en dernier dans `tier`, et rend sa clé. */
export async function rankFirst(page: Page, tier: string): Promise<number> {
  const card = poolCards(page).first();
  const key = await keyOf(card);
  await moveWithDialog(page, card, tier);
  return key;
}

/** Classe les `n` premières cartes de la réserve dans `tier`, dans l'ordre. */
export async function rankFromPool(page: Page, tier: string, n: number): Promise<number[]> {
  const before = await tierCards(page, tier).count();
  const keys: number[] = [];
  for (let i = 0; i < n; i++) keys.push(await rankFirst(page, tier));
  await expect(tierCards(page, tier)).toHaveCount(before + n);
  return keys;
}

/** Affiche toute la réserve (« Show more » révèle 48 cartes à la fois). */
export async function showAll(page: Page) {
  const more = page.getByRole('button', { name: /^Show more/ });
  while (await more.isVisible()) await more.click();
}

/**
 * Choisit une option d'une liste « Sort » / « Rarity » (composant Select, motif ARIA combobox) comme un joueur : ouvrir,
 * cliquer l'option, vérifier que la liste s'est refermée.
 */
export async function choose(page: Page, list: string, option: string) {
  const box = page.getByRole('combobox', { name: list });
  await box.click();
  await page.getByRole('listbox', { name: list }).getByRole('option', { name: option, exact: true }).click();
  await expect(page.getByRole('listbox', { name: list })).toBeHidden();
  await expect(box).toContainText(option);
}

/** Libellés des options d'une liste (ouverte puis refermée par Échap). */
export async function optionsOf(page: Page, list: string): Promise<string[]> {
  await page.getByRole('combobox', { name: list }).click();
  const labels = await page.getByRole('listbox', { name: list }).getByRole('option').allTextContents();
  await page.keyboard.press('Escape');
  return labels.map((l) => l.trim());
}

/** Coche une option d'un sélecteur après l'avoir trouvée par la recherche (liste longue, résumé collant sur mobile). */
export async function pick(page: Page, search: string, name: RegExp) {
  const box = page.getByRole('searchbox');
  await box.fill(search);
  await page.getByRole('checkbox', { name }).or(page.getByRole('radio', { name })).check();
  await box.fill('');
}

/** Brouillon stocké (après le débounce de 300 ms) pour la clé `key`. */
export async function storedDraft(page: Page, key: string) {
  return page.waitForFunction(
    ([storeKey, draftKey]) => {
      const raw = localStorage.getItem(storeKey as string);
      return raw ? (JSON.parse(raw) as { drafts: Record<string, unknown> }).drafts[draftKey as string] : undefined;
    },
    [STORE_KEY, key],
  );
}

/** Attend la fin des animations finies (toast, dialogue, transition de vue) : une opacité partielle fausse le contraste. */
export async function settle(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
}

export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Violations axe sérieuses ou critiques (critère de T13), sous forme lisible : `règle: cibles`. */
export async function axeBlocking(page: Page): Promise<string[]> {
  await settle(page);
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
