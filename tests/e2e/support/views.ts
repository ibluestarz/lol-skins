// T13 étape 3 — Les vues du canvas `design/claude/LEAGUE OF SKINS.html`, rejouées dans l'application.
// Une seule définition sert à la régression visuelle (tests/e2e/visual.spec.ts, images bouchonnées) et à la
// comparaison avec la maquette (tests/recette/mockup.spec.ts, vraies images). Les brouillons sont construits
// avec le domaine (mêmes règles que l'application), puis écrits dans le stockage avant le chargement.
// Les callbacks de addInitScript s'exécutent dans le navigateur.
/// <reference lib="dom" />
import type { Page } from '@playwright/test';
import { chooseSkin, type Draft, draftKey, newDraft, place, toStored } from '../../../src/domain/index.ts';
import { publishedCatalog, publishedManifest } from './catalog.ts';
import { dialog, expect, openEditor, pick, poolCards, poolSearch, selectorCounter, STORE_KEY, toast } from './index.ts';

const catalog = publishedCatalog();

/** ID d'un skin par son nom exact (erreur si absent : la vue ne serait plus celle de la maquette). */
export function skinId(name: string): number {
  const skin = catalog.skins.find((s) => s.name === name);
  if (!skin) throw new Error(`no skin named ${name}`);
  return skin.id;
}
export function championId(name: string): number {
  const champion = catalog.champions.find((c) => c.name === name);
  if (!champion) throw new Error(`no champion named ${name}`);
  return champion.id;
}

type Rows = Partial<Record<'S' | 'A' | 'B' | 'C' | 'D', readonly number[]>>;

/** Brouillon `mode:scope` avec ses rangs (clés de carte), et ses choix de skin en mode Best. */
function draftOf(mode: string, scope: readonly (string | number)[], rows: Rows, choice: Record<number, number> = {}): Draft {
  let d = newDraft(catalog, mode, scope);
  for (const [label, keys] of Object.entries(rows)) {
    const tier = d.tiers.find((t) => t.label === label);
    if (!tier) throw new Error(`no tier ${label}`);
    for (const key of keys) d = place(d, key, tier.id);
  }
  for (const [champion, skin] of Object.entries(choice)) d = chooseSkin(d, catalog, Number(champion), skin);
  return d;
}

/** Écrit les brouillons (une seule fois par contexte : un rechargement garde ce que la page a écrit). */
export async function seed(page: Page, drafts: Draft[]) {
  const store = {
    v: 1,
    savedAt: '2026-11-28T12:00:00.000Z',
    lastScope: Object.fromEntries(drafts.map((d) => [d.mode, draftKey(d)])),
    drafts: Object.fromEntries(drafts.map((d) => [draftKey(d), toStored(d)])),
  };
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key as string, value as string);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORE_KEY, JSON.stringify(store)],
  );
}

/** Ferme le toast « Draft restored » des brouillons injectés (il n'est pas dans les vues de la maquette). */
async function dismissRestore(page: Page) {
  await expect(toast(page)).toContainText('Draft restored');
  await toast(page).getByRole('button', { name: 'Dismiss message' }).click();
  await expect(toast(page)).toHaveCount(0);
}

const best = (champion: string, skin?: string) => ({ key: championId(champion), skin: skin ? skinId(skin) : null });
function bestDraft(rows: Partial<Record<keyof Rows, ReturnType<typeof best>[]>>): Draft {
  const keys: Rows = {};
  const choice: Record<number, number> = {};
  for (const [label, items] of Object.entries(rows)) {
    keys[label as keyof Rows] = items.map((i) => i.key);
    for (const i of items) if (i.skin !== null) choice[i.key] = i.skin;
  }
  return draftOf('best', [], keys, choice);
}

/** Maquette « Review 3 » : 13 champions classés. */
const REVIEW_BEST = () =>
  bestDraft({
    S: [best('Ahri', 'K/DA ALL OUT Ahri'), best('Jinx', 'Star Guardian Jinx'), best('Lux', 'Star Guardian Lux'), best('Yasuo', 'Blood Moon Yasuo')],
    A: [best('Zed', 'PROJECT: Zed'), best('Akali', 'PROJECT: Akali'), best('Ezreal', 'Star Guardian Ezreal'), best("Kai'Sa", "K/DA ALL OUT Kai'Sa"), best('Thresh', 'Blood Moon Thresh')],
    B: [best('Lulu'), best('Janna'), best('Leona', 'PROJECT: Leona')],
    C: [best('Ashe', 'PROJECT: Ashe')],
  });

/** Maquette « After ranking Swain + Fizz » et vues mobiles : 14 champions classés. */
/** `swain` : skin choisi pour Swain, `null` = base (avant le changement de la maquette). */
const AFTER_SWAIN = (swain: string | null = 'Crystal Rose Swain') =>
  bestDraft({
    S: [best('Swain', swain ?? undefined), best('Fizz', 'Little Devil Fizz'), best('Ahri', 'K/DA ALL OUT Ahri'), best('Jinx', 'Star Guardian Jinx')],
    A: [best('Lux', 'Star Guardian Lux'), best('Zed', 'PROJECT: Zed'), best('Akali', 'PROJECT: Akali'), best('Ezreal', 'Star Guardian Ezreal'), best('Yasuo', 'Blood Moon Yasuo')],
    B: [best("Kai'Sa", "K/DA ALL OUT Kai'Sa"), best('Thresh', 'Blood Moon Thresh'), best('Leona', 'PROJECT: Leona')],
    C: [best('Lulu'), best('Ashe', 'PROJECT: Ashe')],
  });

export interface View {
  /** Index de la vue dans le canvas (ordre de `__bundler/page_order`, 1 à 23). */
  readonly mockup: number;
  /** Titre de la vue dans le canvas. */
  readonly title: string;
  readonly width: 1440 | 360;
  readonly height: number;
  readonly theme: 'dark' | 'light';
  /** `false` : la vue n'a pas d'équivalent dans l'application (voir `reason`). */
  readonly setup: ((page: Page) => Promise<void>) | false;
  readonly reason?: string;
}

export const VIEWS: readonly View[] = [
  {
    mockup: 1,
    title: 'Review 1 — Home, desktop, dark',
    width: 1440,
    height: 1100,
    theme: 'dark',
    setup: async (page) => {
      await page.goto('/');
      await expect(page.locator('a.los-mode')).toHaveCount(6);
    },
  },
  {
    mockup: 2,
    title: 'Home — light',
    width: 1440,
    height: 1100,
    theme: 'light',
    setup: async (page) => {
      await page.goto('/');
      await expect(page.locator('a.los-mode')).toHaveCount(6);
    },
  },
  {
    mockup: 3,
    title: 'Review 3 — Tier list with skins ranked',
    width: 1440,
    height: 1500,
    theme: 'dark',
    setup: async (page) => {
      await seed(page, [REVIEW_BEST()]);
      await openEditor(page, '/edit/best');
      await dismissRestore(page);
    },
  },
  {
    mockup: 4,
    title: 'Review 4 — Swain skin gallery open',
    width: 1440,
    height: 1500,
    theme: 'dark',
    setup: async (page) => {
      await seed(page, [REVIEW_BEST()]);
      await openEditor(page, '/edit/best');
      await dismissRestore(page);
      await poolSearch(page).fill('swain');
      await poolCards(page).first().click();
      await expect(page.getByRole('dialog', { name: 'Choose a skin for Swain' })).toBeVisible();
    },
  },
  {
    mockup: 5,
    title: 'Skin Rarity selector — Mythic',
    width: 1440,
    height: 1100,
    theme: 'dark',
    setup: async (page) => {
      await page.goto('/select/rarity?scope=mythic');
      await expect(selectorCounter(page)).toHaveText('173 skins across 1 rarity');
    },
  },
  {
    mockup: 6,
    title: "After ranking Swain + Fizz and replacing Swain's skin",
    width: 1440,
    height: 1500,
    theme: 'light',
    setup: async (page) => {
      await seed(page, [AFTER_SWAIN(null)]);
      await openEditor(page, '/edit/best');
      await dismissRestore(page);
      // Changer le skin de Swain (place inchangée) : le toast de la maquette.
      await page.locator(`[data-card-key="${championId('Swain')}"]`).click();
      await page.getByRole('dialog').getByRole('button', { name: /^Crystal Rose Swain/ }).click();
      await expect(toast(page)).toContainText('Swain now shows Crystal Rose Swain. Position unchanged: S, 1 of 4.');
    },
  },
  {
    mockup: 7,
    title: 'Skin Lines selector — Star Guardian + PROJECT',
    width: 1440,
    height: 1100,
    theme: 'dark',
    setup: async (page) => {
      await page.goto('/select/lines?scope=project+star-guardian');
      await expect(selectorCounter(page)).toHaveText('72 skins across 2 skin lines');
    },
  },
  {
    mockup: 8,
    title: 'Skin Lines editor — shared list with badges',
    width: 1440,
    height: 1500,
    theme: 'dark',
    setup: async (page) => {
      const n = skinId;
      await seed(page, [
        draftOf('lines', ['project', 'star-guardian'], {
          S: [n('Star Guardian Lux'), n('PROJECT: Zed')],
          A: [n('Star Guardian Ahri'), n('PROJECT: Ashe'), n("Star Guardian Kai'Sa")],
          B: [n('PROJECT: Jinx')],
        }),
      ]);
      await openEditor(page, '/edit/lines/project+star-guardian');
      await dismissRestore(page);
    },
  },
  {
    mockup: 9,
    title: 'Selected Champions — Swain + Fizz, search “fizz”',
    width: 1440,
    height: 1500,
    theme: 'light',
    setup: async (page) => {
      const n = skinId;
      await seed(page, [
        draftOf('multi', [50, 105], {
          S: [n('Hextech Swain'), n('Little Devil Fizz')],
          A: [n('Dragon Master Swain'), n('Super Galaxy Fizz')],
          B: [50000],
        }),
      ]);
      await openEditor(page, '/edit/multi/Fizz+Swain');
      await dismissRestore(page);
      await poolSearch(page).fill('fizz');
      await expect(page.locator('.los-result')).toHaveText('12 of 20 shown');
      await poolSearch(page).blur();
    },
  },
  {
    mockup: 10,
    title: 'Full Collection — Unranked sorted by rarity',
    width: 1440,
    height: 1500,
    theme: 'light',
    setup: async (page) => {
      const n = skinId;
      await seed(page, [draftOf('full', [], { S: [n('Hextech Swain'), n('Prestige Fuzz Fizz')], A: [n('Little Devil Fizz')] })]);
      await openEditor(page, '/edit/full');
      await dismissRestore(page);
      await page.getByRole('combobox', { name: 'Sort unranked cards' }).selectOption('rarity');
      await expect(page.locator('.los-group').first()).toBeVisible();
    },
  },
  {
    mockup: 11,
    title: 'Review 2 — Home, mobile, light',
    width: 360,
    height: 1200,
    theme: 'light',
    setup: async (page) => {
      await page.goto('/');
      await expect(page.locator('a.los-mode')).toHaveCount(6);
    },
  },
  {
    mockup: 12,
    title: 'Mobile — champion selector',
    width: 360,
    height: 1200,
    theme: 'light',
    setup: async (page) => {
      await page.goto('/select/multi');
      await pick(page, 'swain', /^Swain/);
      await pick(page, 'fizz', /^Fizz/);
      await page.getByRole('searchbox').blur();
      await page.evaluate(() => {
        window.scrollTo(0, 0);
      });
      await expect(selectorCounter(page)).toHaveText('25 skins from 2 champions');
    },
  },
  {
    mockup: 13,
    title: 'Mobile — editor',
    width: 360,
    height: 1200,
    theme: 'dark',
    setup: async (page) => {
      await seed(page, [AFTER_SWAIN()]);
      await openEditor(page, '/edit/best');
      await dismissRestore(page);
    },
  },
  {
    mockup: 14,
    title: 'Mobile — skin picker sheet',
    width: 360,
    height: 1200,
    theme: 'dark',
    setup: async (page) => {
      await seed(page, [AFTER_SWAIN()]);
      await openEditor(page, '/edit/best');
      await dismissRestore(page);
      await page.locator(`[data-card-key="${championId('Swain')}"]`).click();
      await expect(page.getByRole('dialog', { name: 'Choose a skin for Swain' })).toBeVisible();
    },
  },
  {
    mockup: 15,
    title: 'Mobile — Move to… sheet',
    width: 360,
    height: 1200,
    theme: 'light',
    setup: async (page) => {
      await seed(page, [AFTER_SWAIN()]);
      await openEditor(page, '/edit/best');
      await dismissRestore(page);
      const fizz = page.locator(`[data-card-key="${championId('Fizz')}"]`);
      await fizz.focus();
      await page.keyboard.press('Enter');
      await page.getByRole('dialog').getByRole('button', { name: /^Move .+ to…$/ }).click();
      await expect(page.getByRole('dialog', { name: 'Move Fizz' })).toBeVisible();
    },
  },
  {
    mockup: 16,
    title: 'State — loading',
    width: 1440,
    height: 1300,
    theme: 'dark',
    setup: async (page) => {
      await page.route(/\/catalog-files\//, () => undefined);
      await page.goto('/edit/best');
      await expect(page.locator('[aria-busy="true"]').first()).toBeAttached();
    },
  },
  {
    mockup: 17,
    title: 'State — image unavailable',
    width: 1440,
    height: 1300,
    theme: 'dark',
    setup: async (page) => {
      await page.route(/\/(loading|splash)\/(Swain_3|Ahri_15)\.jpg$/, (route) => route.fulfill({ status: 404, body: '' }));
      await seed(page, [draftOf('full', [], { S: [skinId('Tyrant Swain'), skinId('Little Devil Fizz')], A: [skinId('K/DA Ahri')] })]);
      await openEditor(page, '/edit/full');
      await dismissRestore(page);
      await poolSearch(page).fill('swain');
      await expect(page.locator('.los-ph-note').first()).toBeVisible();
    },
  },
  {
    mockup: 18,
    title: 'State — catalog unavailable',
    width: 1440,
    height: 1300,
    theme: 'light',
    setup: async (page) => {
      await page.route('**/catalog/current.json', (route) => route.fulfill({ status: 503, body: '' }));
      await page.goto('/edit/best');
      await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    },
  },
  {
    mockup: 19,
    title: 'State — Unranked empty (All ranked)',
    width: 1440,
    height: 1300,
    theme: 'dark',
    setup: async (page) => {
      const fizz = catalog.skins.filter((s) => s.championId === 105).map((s) => s.id);
      await seed(page, [draftOf('single', [105], { S: fizz.slice(0, 3), A: fizz.slice(3, 6), B: fizz.slice(6, 9), C: fizz.slice(9) })]);
      await openEditor(page, '/edit/single/Fizz');
      await dismissRestore(page);
      await expect(page.getByText('All ranked')).toBeVisible();
    },
  },
  {
    mockup: 20,
    title: 'State — search with no results',
    width: 1440,
    height: 1300,
    theme: 'light',
    setup: async (page) => {
      await seed(page, [REVIEW_BEST()]);
      await openEditor(page, '/edit/best');
      await dismissRestore(page);
      await poolSearch(page).fill('Teemo zz');
      await expect(page.getByText('No matching results')).toBeVisible();
    },
  },
  {
    mockup: 21,
    title: 'State — draft restored',
    width: 1440,
    height: 1300,
    theme: 'dark',
    setup: async (page) => {
      await seed(page, [REVIEW_BEST()]);
      await openEditor(page, '/edit/best');
      await expect(toast(page)).toContainText('Draft restored — 13 cards ranked.');
    },
  },
  {
    mockup: 22,
    title: 'State — local save failed',
    width: 1440,
    height: 1300,
    theme: 'dark',
    setup: async (page) => {
      await seed(page, [REVIEW_BEST()]);
      await page.addInitScript(() => {
        Storage.prototype.setItem = function setItem() {
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        };
      });
      await openEditor(page, '/edit/best');
      await dismissRestore(page);
      await poolCards(page).first().click();
      await page.getByRole('dialog').getByRole('button', { name: /^Move .+ to…$/ }).click();
      await dialog(page).getByRole('button', { name: /^C \d+ cards?$/ }).click();
      await dialog(page).getByRole('button', { name: 'Move here' }).click();
      await expect(page.locator('.los-save')).toContainText('Not saved');
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
    },
  },
  {
    mockup: 23,
    title: 'State — skin line source unavailable',
    width: 1440,
    height: 1300,
    theme: 'light',
    // T14 (E6) : catalogue publié par une synchro dont skinlines.json était indisponible (dernière table vérifiée).
    setup: async (page) => {
      const m = publishedManifest();
      await page.route('**/catalog/current.json', (route) =>
        route.fulfill({ json: { ...m, familiesCoverage: { ...m.familiesCoverage, namesVerified: false, mapValidatedAt: '2026-11-27' } } }),
      );
      await page.goto('/select/lines?scope=project+star-guardian');
      await expect(selectorCounter(page)).toHaveText('72 skins across 2 skin lines');
      await expect(page.getByRole('status').filter({ hasText: 'Skin line source unavailable' })).toBeVisible();
    },
  },
];
