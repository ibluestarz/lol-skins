// T19 — Emotes et Summoner Icons (parcours, filtre d'équipes, brouillons), tris par date de sortie, et brouillons
// existants des six modes de skins après la mise à jour.
/// <reference lib="dom" />
import {
  brandLink,
  cardOf,
  choose,
  dialog,
  expect,
  keyOf,
  keysIn,
  moveWithDialog,
  openEditor,
  optionsOf,
  poolCards,
  poolSearch,
  saveStatus,
  STORE_KEY,
  storedDraft,
  test,
  tierCards,
  toast,
  unranked,
} from './support/index.ts';
import { frozenCollectibles, LIVE_CATALOG } from './support/catalog.ts';

const teamsOnly = { name: 'Esports teams only' };

const DATE_SORTS = ['Date added: newest first', 'Date added: oldest first'] as const;

const MODES = [
  { title: 'Emotes', path: '/edit/emotes', key: 'emotes:all', type: 'emote', search: 'Search emotes', sorts: ['A → Z', 'Z → A', ...DATE_SORTS], team: 3532, generic: 3557, genericName: 'Worlds 2020', teamName: 'Fnatic' },
  { title: 'Summoner Icons', path: '/edit/icons', key: 'icons:all', type: 'icon', search: 'Search summoner icons', sorts: ['A → Z', 'Z → A', 'Rarity', ...DATE_SORTS], team: 1000, generic: 1117, genericName: '2016 MSI: NA', teamName: '2016 LCL Hard Random' },
] as const;

for (const m of MODES) {
  test.describe(m.title, () => {
    test('home card → editor; a ranked card survives the filter, the sort and a reload @smoke', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('navigation', { name: 'Tier list modes' }).getByRole('link', { name: new RegExp(`^${m.title} `) }).click();
      await expect(page).toHaveURL(m.path);
      await expect(poolCards(page).first()).toBeVisible();
      await expect(poolSearch(page)).toHaveAttribute('placeholder', m.search);
      const total = Number(((await unranked(page).textContent()) ?? '').replace(/\D/g, ''));
      if (!LIVE_CATALOG) expect(total).toBe(frozenCollectibles()[m.type].items.length);

      // Tris et filtres de ce mode : pas de genre ; ajout au jeu (T20) ; la rareté seulement pour les icônes.
      expect(await optionsOf(page, 'Sort unranked cards')).toEqual(m.sorts);
      await expect(page.getByRole('group', { name: 'Gender' })).toHaveCount(0);
      await expect(page.getByRole('checkbox', { name: 'Group by champion' })).toHaveCount(0);
      await expect(page.getByRole('combobox', { name: 'Filter by rarity' })).toHaveCount(m.type === 'icon' ? 1 : 0);
      const filter = page.getByRole('checkbox', teamsOnly);
      await expect(filter).not.toBeChecked();

      // L'objet générique est classé : le filtre ne le retire pas de son rang.
      await poolSearch(page).fill(m.genericName);
      await expect(cardOf(page, m.generic)).toBeVisible();
      await moveWithDialog(page, cardOf(page, m.generic), 'S');
      await poolSearch(page).fill('');
      await filter.check();
      await choose(page, 'Sort unranked cards', 'Z → A');
      await expect(page.locator('.los-result')).toHaveText(new RegExp(`^\\d+ of ${total - 1} shown$`));
      await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([m.generic]);
      await storedDraft(page, m.key);
      await expect(saveStatus(page)).toContainText(/saved/i);

      await page.reload();
      await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([m.generic]);
      await expect(page.getByRole('checkbox', teamsOnly)).not.toBeChecked();
      await brandLink(page).click();
      await expect(page.locator(`a.los-mode[href="${m.path}"]`)).toContainText('Draft: 1 ranked');
    });

    test('“Esports teams only” includes a team object, excludes a generic event, and the count follows', async ({ page }) => {
      await openEditor(page, m.path);
      const result = page.locator('.los-result');
      for (const [name, key] of [[m.teamName, m.team], [m.genericName, m.generic]] as const) {
        await poolSearch(page).fill(name);
        await expect(cardOf(page, key)).toBeVisible();
      }
      await page.getByRole('checkbox', teamsOnly).check();
      await expect(cardOf(page, m.generic)).toHaveCount(0);
      await poolSearch(page).fill(m.teamName);
      await expect(cardOf(page, m.team)).toBeVisible();
      await poolSearch(page).fill('');
      if (!LIVE_CATALOG) {
        const { items } = frozenCollectibles()[m.type];
        await expect(result).toHaveText(`${items.filter((i) => i.team).length} of ${items.length} shown`);
      }
    });

    test('keyboard: Enter opens “Move to…”; undo puts the card back; export shows the list', async ({ page }) => {
      await openEditor(page, m.path);
      const first = poolCards(page).first();
      const key = await keyOf(first);
      await first.focus();
      await page.keyboard.press('Enter');
      await expect(dialog(page)).toBeVisible();
      await dialog(page).getByRole('button', { name: 'Move here' }).click();
      await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([key]);
      await page.getByRole('button', { name: 'Export', exact: true }).click();
      await expect(dialog(page)).toHaveAccessibleName('Export tier list');
      await expect(dialog(page).getByRole('button', { name: 'Download PNG' })).toBeEnabled();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
      await expect(tierCards(page, 'S')).toHaveCount(0);
    });
  });
}

test('an object without an illustration shows its name and can be ranked', async ({ page }) => {
  test.skip(LIVE_CATALOG, 'frozen data only');
  await openEditor(page, '/edit/emotes');
  await poolSearch(page).fill('Mastery 4');
  await expect(cardOf(page, 4).locator('.los-ph-note')).toHaveAttribute('data-text', 'Image unavailable');
  await expect(cardOf(page, 4)).toContainText('Mastery 4');
  await moveWithDialog(page, cardOf(page, 4), 'A');
  await expect.poll(() => keysIn(tierCards(page, 'A'))).toEqual([4]);
});

test('icons of unknown rarity stay reachable, in the last group of the rarity sort', async ({ page }) => {
  test.skip(LIVE_CATALOG, 'frozen data only');
  await openEditor(page, '/edit/icons');
  await choose(page, 'Sort unranked cards', 'Rarity');
  const more = page.getByRole('button', { name: /^Show more/ });
  while (await more.isVisible()) await more.click();
  await expect(page.locator('.los-group').last()).toContainText('Unknown rarity');
});

for (const m of MODES) {
  test(`${m.title}: “Date added” sorts both ways by patch number, unknown last, without moving a ranked card`, async ({ page }) => {
    test.skip(LIVE_CATALOG, 'frozen data only');
    const order = new Map(frozenCollectibles()[m.type].items.map((i) => {
      const [major = 0, minor = 0] = (i.added?.patch ?? '').split('.').map(Number);
      return [i.id, i.added ? major * 1000 + minor : null] as const;
    }));
    await openEditor(page, m.path);
    await poolSearch(page).fill(m.teamName);
    await expect(cardOf(page, m.team)).toBeVisible();
    await expect(page.locator('.los-card', { has: cardOf(page, m.team) })).toHaveAttribute('title', / · Added in patch \d+\.\d+$/);
    await moveWithDialog(page, cardOf(page, m.team), 'S');
    await poolSearch(page).fill('');
    for (const [label, dir] of [[DATE_SORTS[0], -1], [DATE_SORTS[1], 1]] as const) {
      await choose(page, 'Sort unranked cards', label);
      const more = page.getByRole('button', { name: /^Show more/ });
      while (await more.isVisible()) await more.click();
      await expect.poll(async () => {
        const all = (await keysIn(poolCards(page))).map((k) => order.get(k) ?? null);
        const known = all.filter((o) => o !== null);
        return all.length === order.size - 1 && all.slice(known.length).every((o) => o === null) && known.every((o, i) => i === 0 || ((known[i - 1] as number) - o) * dir <= 0);
      }).toBe(true);
      await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([m.team]);
    }
  });
}

test.describe('release date sorts', () => {
  const NEWEST = 'Release date: newest first';
  const OLDEST = 'Release date: oldest first';

  test('every skin mode offers both directions; unknown dates come last both ways', async ({ page }) => {
    test.skip(LIVE_CATALOG, 'frozen data only');
    for (const path of ['/edit/full', '/edit/best', '/edit/lines/project', '/edit/single/Fizz', '/edit/multi/Fizz+Swain', '/edit/rarity/mythic']) {
      await openEditor(page, path);
      expect(await optionsOf(page, 'Sort unranked cards'), path).toEqual(expect.arrayContaining([NEWEST, OLDEST]));
    }
    const { releases } = frozenCollectibles();
    const dateOf = new Map<number, string>(releases.patches.flatMap((p) => p.skins.map((id) => [id, p.date] as const)));
    dateOf.set(105000, releases.champions['105'] ?? '');
    await openEditor(page, '/edit/single/Fizz');
    for (const [label, dir] of [[NEWEST, -1], [OLDEST, 1]] as const) {
      await choose(page, 'Sort unranked cards', label);
      await expect.poll(async () => {
        const dates = (await keysIn(poolCards(page))).map((k) => dateOf.get(k) ?? null);
        const known = dates.filter((d) => d !== null);
        const unknownLast = dates.slice(known.length).every((d) => d === null);
        return known.length > 1 && unknownLast && known.every((d, i) => i === 0 || (known[i - 1] as string).localeCompare(d) * dir <= 0);
      }).toBe(true);
    }
  });

  test('changing the sort never reorders a tier', async ({ page }) => {
    await openEditor(page, '/edit/single/Fizz');
    for (const key of [105001, 105000, 105002]) await moveWithDialog(page, cardOf(page, key), 'S');
    for (const label of [NEWEST, OLDEST]) {
      await choose(page, 'Sort unranked cards', label);
      await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([105001, 105000, 105002]);
    }
  });

  test('without the dates file the editor opens, without the date sorts', async ({ page }) => {
    test.skip(LIVE_CATALOG, 'frozen data only');
    await page.route('**/collectibles/current.json', (route) => route.fulfill({ status: 503 }));
    await openEditor(page, '/edit/full');
    expect(await optionsOf(page, 'Sort unranked cards')).not.toContain(NEWEST);
  });
});

test('an unavailable emote file shows the error; “Try again” recovers', async ({ page }) => {
  test.skip(LIVE_CATALOG, 'frozen data only');
  let down = true;
  await page.route('**/collectibles/current.json', (route) => (down ? route.fulfill({ status: 503 }) : route.fallback()));
  await page.goto('/edit/emotes');
  await expect(page.getByRole('alert')).toContainText('Catalog unavailable');
  down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(poolCards(page).first()).toBeVisible();
});

test('the drafts of the six existing modes are restored after the update @smoke', async ({ page }) => {
  const draft = (title: string, items: number[], choice: Record<string, number> = {}): { schemaVersion: number; catalogVersion: string; title: string; tiers: { id: string; label: string; color: string; items: number[] }[]; choice: Record<string, number> } => ({
    schemaVersion: 1,
    catalogVersion: '16.23.1',
    title,
    tiers: [{ id: 't1', label: 'S', color: '#E9A07A', items }, { id: 't2', label: 'A', color: '#E6C36A', items: [] }],
    choice,
  });
  // Format écrit par la version précédente de l'application, un brouillon par mode.
  const cases = [
    ['full:all', '/edit/full', draft('My full', [105001, 50001])],
    ['best:all', '/edit/best', draft('My best', [105, 50], { 105: 105001 })],
    ['lines:project', '/edit/lines/project', draft('My lines', [238003])],
    ['single:105', '/edit/single/Fizz', draft('My Fizz', [105002, 105000])],
    ['multi:50+105', '/edit/multi/Fizz+Swain', draft('My two', [50000, 105001])],
    ['rarity:mythic', '/edit/rarity/mythic', draft('My mythics', [105015])],
  ] as const;
  const store = {
    v: 1,
    savedAt: '2026-11-30T12:00:00.000Z',
    lastScope: Object.fromEntries(cases.map(([key]) => [key.slice(0, key.indexOf(':')), key])) as Record<string, string>,
    drafts: Object.fromEntries(cases.map(([key, , d]) => [key, d] as const)) as Record<string, unknown>,
  };
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key as string)) localStorage.setItem(key as string, value as string);
    },
    [STORE_KEY, JSON.stringify(store)],
  );
  for (const [key, path, d] of cases) {
    await openEditor(page, path);
    await expect(page.locator('#draft-title')).toHaveValue(d.title);
    await expect.poll(() => keysIn(tierCards(page, 'S')), key).toEqual(d.tiers[0]?.items);
    await expect(toast(page)).toContainText('Draft restored');
  }
  // Ouvrir les nouveaux modes ne touche à aucun brouillon existant.
  await openEditor(page, '/edit/icons');
  const raw = await page.evaluate((k) => localStorage.getItem(k), STORE_KEY);
  const { drafts: saved } = JSON.parse(raw ?? '{}') as { drafts: Record<string, { tiers: { items: number[] }[]; choice: Record<string, number> }> };
  for (const [key, , d] of cases) {
    expect(saved[key]?.tiers[0]?.items, key).toEqual(d.tiers[0]?.items);
    expect(saved[key]?.choice, key).toEqual(d.choice);
  }
});

test.describe('Items (T22)', () => {
  const byName = (name: string) => {
    const found = frozenCollectibles().item.items.find((i) => i.name === name);
    if (!found) throw new Error(name);
    return found.id;
  };

  test('home card → editor; Mode and Period filter the pool, never the tiers; a reload keeps the rank @smoke', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Tier list modes' }).getByRole('link', { name: /^Items / }).click();
    await expect(page).toHaveURL('/edit/items');
    await expect(poolSearch(page)).toHaveAttribute('placeholder', 'Search items');
    const total = Number(((await unranked(page).textContent()) ?? '').replace(/\D/g, ''));
    expect(await optionsOf(page, 'Filter by period')).toEqual(['All', 'This patch', 'Deleted']);
    const modes = await optionsOf(page, 'Filter by game mode');
    expect(modes.slice(0, 5)).toEqual(['All modes', "Summoner's Rift", 'ARAM', 'Arena', 'Classic Rift']);
    expect(modes.slice(5).every((m) => m.endsWith('(retired)'))).toBe(true);
    await expect(page.getByRole('checkbox', teamsOnly)).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Gender' })).toHaveCount(0);

    // Infinity Edge : rangé en S, il y reste quels que soient les filtres.
    const edge = byName('Infinity Edge');
    await poolSearch(page).fill('Infinity Edge');
    await expect(cardOf(page, edge)).toHaveAccessibleName(/^Infinity Edge, SR · ARAM · Arena · Classic, /);
    await moveWithDialog(page, cardOf(page, edge), 'S');
    await poolSearch(page).fill('');

    const result = page.locator('.los-result');
    await choose(page, 'Filter by game mode', 'ARAM');
    await choose(page, 'Filter by period', 'This patch');
    if (!LIVE_CATALOG) {
      const items = frozenCollectibles().item.items.filter((i) => i.id !== edge);
      await expect(result).toHaveText(`${items.filter((i) => i.item?.now.includes('aram')).length} of ${total - 1} shown`);
    }
    // Recherche : sur le catalogue réel (712 objets), la réserve n'affiche d'abord qu'une partie des cartes.
    const goredrinker = byName('Goredrinker');
    await poolSearch(page).fill('Goredrinker');
    await expect(cardOf(page, goredrinker)).toHaveCount(0);
    await choose(page, 'Filter by period', 'Deleted');
    await expect(cardOf(page, goredrinker)).toBeVisible();
    await expect(cardOf(page, goredrinker)).toHaveAccessibleName(/^Goredrinker, Arena, /);
    await poolSearch(page).fill('');
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([edge]);

    // « Clear search and filters » remet Mode et Period à zéro.
    await poolSearch(page).fill('zzzz');
    await page.getByRole('button', { name: /Clear search and filters/ }).click();
    await expect(page.getByRole('combobox', { name: 'Filter by period' })).toContainText('All');
    await expect(result).toHaveText(`${total - 1} cards`);

    // Export en image : les icônes Data Dragon se dessinent (CORS ouvert).
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await expect(dialog(page)).toHaveAccessibleName('Export tier list');
    const preview = dialog(page).getByRole('img', { name: 'Preview of the exported image: ITEMS' });
    await expect(preview).toBeVisible();
    expect(await preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(1000);
    await expect(dialog(page).getByRole('button', { name: 'Download PNG' })).toBeEnabled();
    await page.keyboard.press('Escape');

    await storedDraft(page, 'items:all');
    await page.reload();
    await expect.poll(() => keysIn(tierCards(page, 'S'))).toEqual([edge]);
    await expect(cardOf(page, edge).locator('img')).toHaveAttribute('src', /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/[\d.]+\/img\/item\/3031\.png$/);
  });
});
