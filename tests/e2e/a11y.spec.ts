// T13 étape 2 — axe-core sur chaque vue et chaque état de la maquette, dans les deux thèmes.
// Critère : aucune violation sérieuse ou critique (WCAG 2.2 A/AA). Mouvement réduit : rien n'est à mi-transition.
// Les callbacks de addInitScript s'exécutent dans le navigateur.
/// <reference lib="dom" />
import { publishedCatalog } from './support/catalog.ts';
import {
  alertdialog,
  axeBlocking,
  choose,
  dialog,
  expect,
  moveWithDialog,
  openEditor,
  type Page,
  pick,
  poolCards,
  poolSearch,
  rankFromPool,
  selectorCounter,
  STORE_KEY,
  test,
  toast,
} from './support/index.ts';

const FIZZ_SKINS = publishedCatalog()
  .skins.filter((s) => s.championId === 105)
  .map((s) => s.id);

/** Brouillon Fizz entièrement classé en S (état « All ranked »), écrit avant le chargement de la page. */
async function seedAllRanked(page: Page) {
  const tier = (id: string, label: string, color: string, items: number[]) => ({ id, label, color, items });
  const store = {
    v: 1,
    savedAt: '2026-11-28T12:00:00.000Z',
    lastScope: { single: 'single:105' },
    drafts: {
      'single:105': {
        schemaVersion: 1,
        catalogVersion: publishedCatalog().version,
        title: 'Fizz skins',
        tiers: [
          tier('t1', 'S', '#E9A07A', FIZZ_SKINS),
          tier('t2', 'A', '#E6C36A', []),
          tier('t3', 'B', '#B6D58F', []),
          tier('t4', 'C', '#86C8DA', []),
          tier('t5', 'D', '#B4ACE3', []),
        ],
        choice: {},
      },
    },
  };
  await page.addInitScript(
    ([key, value]) => {
      localStorage.setItem(key as string, value as string);
    },
    [STORE_KEY, JSON.stringify(store)],
  );
}

/** Chaque état : un nom lisible et la mise en place (après le choix du thème). */
const STATES: { name: string; setup: (page: Page) => Promise<void> }[] = [
  {
    name: 'home',
    setup: async (page) => {
      await page.goto('/');
      await expect(page.getByRole('navigation', { name: 'Tier list modes' }).getByRole('link')).toHaveCount(9);
    },
  },
  {
    name: 'editor — Summoner Icons, Esports teams only',
    setup: async (page) => {
      await openEditor(page, '/edit/icons');
      await page.getByRole('checkbox', { name: 'Esports teams only' }).check();
    },
  },
  {
    name: 'editor — Emotes',
    setup: (page) => openEditor(page, '/edit/emotes'),
  },
  {
    name: 'editor — Items, ARAM, Deleted',
    setup: async (page) => {
      await openEditor(page, '/edit/items');
      await choose(page, 'Filter by game mode', 'ARAM');
      await choose(page, 'Filter by period', 'Deleted');
    },
  },
  {
    name: 'selector — Skin Lines, empty',
    setup: async (page) => {
      await page.goto('/select/lines');
      await expect(page.getByRole('checkbox').first()).toBeVisible();
    },
  },
  {
    name: 'selector — Skin Lines, Star Guardian + PROJECT',
    setup: async (page) => {
      await page.goto('/select/lines?scope=project+star-guardian');
      await expect(selectorCounter(page)).toHaveText('72 skins across 2 skin lines');
    },
  },
  {
    name: 'selector — Single, no results',
    setup: async (page) => {
      await page.goto('/select/single');
      await page.getByRole('searchbox').fill('zzzz');
      await expect(page.getByText('No matching results.')).toBeVisible();
    },
  },
  {
    name: 'selector — Selected, Swain + Fizz',
    setup: async (page) => {
      await page.goto('/select/multi');
      await pick(page, 'swain', /^Swain/);
      await pick(page, 'fizz', /^Fizz/);
      await expect(selectorCounter(page)).toHaveText('25 skins from 2 champions');
    },
  },
  {
    name: 'selector — Skin Rarity, Mythic',
    setup: async (page) => {
      await page.goto('/select/rarity?scope=mythic');
      await expect(selectorCounter(page)).toHaveText('173 skins across 1 rarity');
    },
  },
  {
    name: 'editor — Best, ranked cards',
    setup: async (page) => {
      await openEditor(page, '/edit/best');
      await poolSearch(page).fill('swain');
      await poolCards(page).first().click();
      await page.getByRole('dialog').getByRole('button', { name: /^Move .+ to…$/ }).click();
      await dialog(page).getByRole('button', { name: /^S \d+ cards?$/ }).click();
      await dialog(page).getByRole('button', { name: 'Move here' }).click();
      await expect(dialog(page)).toBeHidden();
      await poolSearch(page).fill('');
    },
  },
  {
    name: 'editor — Selected, grouped by champion',
    setup: async (page) => {
      await openEditor(page, '/edit/multi/Fizz+Swain');
      await page.getByRole('checkbox', { name: 'Group by champion' }).check();
      await expect(page.locator('.los-group').first()).toBeVisible();
    },
  },
  {
    name: 'editor — Full, sorted by rarity',
    setup: async (page) => {
      await openEditor(page, '/edit/full');
      await choose(page, 'Sort unranked cards', 'Rarity');
      await expect(page.locator('.los-group').first()).toBeVisible();
    },
  },
  {
    name: 'editor — Skin Lines with badges',
    setup: async (page) => {
      await openEditor(page, '/edit/lines/project+star-guardian');
      await expect(page.locator('.los-badge').first()).toBeVisible();
    },
  },
  {
    name: 'editor — Unranked empty (All ranked)',
    setup: async (page) => {
      await seedAllRanked(page);
      await openEditor(page, '/edit/single/Fizz');
      await expect(page.getByText('All ranked')).toBeVisible();
    },
  },
  {
    name: 'editor — search with no results',
    setup: async (page) => {
      await openEditor(page, '/edit/single/Fizz');
      await poolSearch(page).fill('zzzz');
      await expect(page.getByText('No matching results')).toBeVisible();
    },
  },
  {
    name: 'editor — draft restored toast',
    setup: async (page) => {
      await seedAllRanked(page);
      await openEditor(page, '/edit/single/Fizz');
      await expect(toast(page)).toContainText('Draft restored');
    },
  },
  {
    name: 'editor — local save failed',
    setup: async (page) => {
      await page.addInitScript(() => {
        Storage.prototype.setItem = function setItem() {
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        };
      });
      await openEditor(page, '/edit/single/Fizz');
      await rankFromPool(page, 'S', 1);
      await expect(page.locator('.los-save')).toContainText('Not saved');
    },
  },
  {
    name: 'dialog — Move to…',
    setup: async (page) => {
      await openEditor(page, '/edit/single/Fizz');
      await poolCards(page).first().click();
      await expect(dialog(page)).toBeVisible();
    },
  },
  {
    name: 'dialog — skin picker',
    setup: async (page) => {
      await openEditor(page, '/edit/best');
      await poolSearch(page).fill('swain');
      await poolCards(page).first().click();
      await expect(page.getByRole('dialog', { name: /^Choose a skin for / })).toBeVisible();
    },
  },
  {
    name: 'dialog — tier menu',
    setup: async (page) => {
      await openEditor(page, '/edit/single/Fizz');
      await page.getByRole('button', { name: 'Edit tier S' }).click();
      await expect(dialog(page)).toBeVisible();
    },
  },
  {
    name: 'dialog — delete a filled tier, then the Undo toast',
    setup: async (page) => {
      await openEditor(page, '/edit/single/Fizz');
      await rankFromPool(page, 'S', 2);
      await page.getByRole('button', { name: 'Edit tier S' }).click();
      await dialog(page).getByRole('button', { name: 'Delete tier' }).click();
      await expect(dialog(page).getByRole('alert')).toContainText('will return to Unranked');
      expect(await axeBlocking(page)).toEqual([]);
      await dialog(page).getByRole('button', { name: 'Delete and unrank cards' }).click();
      await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeVisible();
    },
  },
  {
    name: 'dialog — reset',
    setup: async (page) => {
      await openEditor(page, '/edit/single/Fizz');
      await moveWithDialog(page, poolCards(page).first(), 'S');
      await page.locator('.los-tools').getByRole('button', { name: 'Reset', exact: true }).click();
      await expect(alertdialog(page)).toBeVisible();
    },
  },
  {
    name: 'state — loading',
    setup: async (page) => {
      // Catalogue jamais servi : le squelette reste affiché.
      await page.route(/\/catalog-files\//, () => undefined);
      await page.goto('/edit/full');
      await expect(page.locator('[aria-busy="true"]').first()).toBeAttached();
    },
  },
  {
    name: 'state — catalog unavailable',
    setup: async (page) => {
      await page.route('**/catalog/current.json', (route) => route.fulfill({ status: 503, body: '' }));
      await page.goto('/edit/full');
      await expect(page.getByRole('heading', { level: 1, name: 'Catalog unavailable' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    },
  },
  {
    name: 'state — tier list cannot be opened',
    setup: async (page) => {
      await page.goto('/edit/multi/Swain+Nobody');
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'state — page not found',
    setup: async (page) => {
      await page.goto('/does-not-exist');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    },
  },
];

for (const theme of ['dark', 'light'] as const) {
  test.describe(`axe — ${theme} theme`, () => {
    for (const state of STATES) {
      test(state.name, async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
        await state.setup(page);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        // Le pointeur ne survole rien (un survol change opacités et contours).
        await page.mouse.move(0, 0);
        expect(await axeBlocking(page)).toEqual([]);
      });
    }
  });
}
