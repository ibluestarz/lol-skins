import { describe, expect, it } from 'vitest';
import { cardImage } from '../editor/cardImage.ts';
import { cardLabel, cardText, cardTitle, releaseLabel } from '../editor/cardText.ts';
import { exportModel } from '../export/model.ts';
import { catalog as skins, FIZZ, SWAIN } from './__fixtures__/catalog.ts';
import {
  canonicalize,
  type Catalog,
  chooseSkin,
  type Collectible,
  type CollectibleType,
  type Draft,
  draftKey,
  indexCatalog,
  migrateDraft,
  newDraft,
  parseDraftKey,
  place,
  pool,
  poolSorts,
  type PoolView,
  rankedKeys,
  releaseOf,
  resolveCard,
  toStored,
} from './index.ts';

const item = (type: CollectibleType, id: number, name: string, over: Partial<Collectible> = {}): Collectible => ({
  type, id, name, image: `v1/${type}/${id}.png`, rarityId: null, team: null, ...over,
});

const catalog: Catalog = {
  ...skins,
  collectibles: {
    patch: '16.23',
    emote: [item('emote', 7, 'Bee Happy'), item('emote', 3557, 'Worlds 2020'), item('emote', 3532, 'Fnatic', { team: 'Fnatic' })],
    icon: [
      item('icon', 0, 'Blue Minion Bruiser Icon', { rarityId: 'standard' }),
      item('icon', 7, 'Zed Icon', { rarityId: null }),
      item('icon', 1000, '2016 LCL Hard Random', { rarityId: 'rare', team: 'Hard Random' }),
      item('icon', 1117, '2016 MSI: NA', { rarityId: 'mythic' }),
    ],
  },
};
const keys = (v: PoolView): number[] => v.groups.flatMap((g) => g.items.map((c) => c.key));
const ids = (v: PoolView): number[] => keys(v);

describe('Emotes and Summoner Icons (T19)', () => {
  it('each mode has its own draft key, no scope, and everything starts in Unranked', () => {
    for (const [mode, n] of [['emotes', 3], ['icons', 4]] as const) {
      const d = newDraft(catalog, mode);
      expect(draftKey(d)).toBe(`${mode}:all`);
      expect(parseDraftKey(`${mode}:all`)).toEqual({ mode, scope: [] });
      expect(() => canonicalize(catalog, mode, ['x'])).toThrow();
      expect(pool(d, catalog)).toMatchObject({ eligible: n, unranked: n, matched: n });
    }
    expect(newDraft(catalog, 'icons').title).toBe('My Summoner Icons');
  });

  it('the same numeric ID is a different object in each mode; ID 0 can be ranked', () => {
    const emote = resolveCard(catalog, newDraft(catalog, 'emotes'), 7);
    const icon = resolveCard(catalog, newDraft(catalog, 'icons'), 7);
    expect(emote).toMatchObject({ kind: 'emote', item: { name: 'Bee Happy' } });
    expect(icon).toMatchObject({ kind: 'icon', item: { name: 'Zed Icon' } });
    expect(rankedKeys(place(newDraft(catalog, 'icons'), 0, 't1'))).toEqual([0]);
    expect(() => place(newDraft(catalog, 'full'), 0, 't1')).toThrow(TypeError);
  });

  it('“Esports teams only” keeps team objects, leaves out generic Worlds and MSI ones, and never touches ranks', () => {
    expect(ids(pool(newDraft(catalog, 'emotes'), catalog, { teams: true }))).toEqual([3532]);
    expect(ids(pool(newDraft(catalog, 'icons'), catalog, { teams: true }))).toEqual([1000]);
    const ranked = place(place(newDraft(catalog, 'icons'), 1117, 't1'), 0, 't1');
    const view = pool(ranked, catalog, { teams: true, sort: 'rarity' });
    expect(view).toMatchObject({ unranked: 2, matched: 1 });
    expect(ranked.tiers[0]?.items).toEqual([1117, 0]);
  });

  it('searches by name, sorts A–Z and Z–A, and puts unknown rarities last', () => {
    const d = newDraft(catalog, 'icons');
    expect(ids(pool(d, catalog, { search: 'hard random' }))).toEqual([1000]);
    expect(ids(pool(d, catalog))).toEqual([1000, 1117, 0, 7]);
    expect(ids(pool(d, catalog, { sort: 'za' }))).toEqual([7, 0, 1117, 1000]);
    const byRarity = pool(d, catalog, { sort: 'rarity' });
    expect(ids(byRarity)).toEqual([1117, 1000, 0, 7]);
    expect(byRarity.groups.at(-1)).toMatchObject({ id: 'unknown', label: 'Unknown rarity' });
    // Le groupement par champion n'a pas de sens ici : il est ignoré.
    expect(pool(d, catalog, { group: 'champion' }).grouping).toBe('none');
  });

  it('offers rarity and the date added only where the data has them (older files have no patch)', () => {
    expect(poolSorts(catalog, 'icons')).toEqual(['az', 'za', 'rarity']);
    expect(poolSorts(catalog, 'emotes')).toEqual(['az', 'za']);
    const dated: Catalog = { ...catalog, collectibles: { patch: '16.23', emote: [item('emote', 1, 'Wow', { added: { patch: '8.1' } })] } };
    expect(poolSorts(dated, 'emotes')).toEqual(['az', 'za', 'newest', 'oldest']);
  });

  it('sorts by patch number (9.2 before 10.1), ties by name, unknown last both ways; ranks never move', () => {
    const cat: Catalog = {
      ...catalog,
      collectibles: {
        patch: '16.23',
        icon: [
          item('icon', 1, 'Zed', { added: { patch: '10.1' } }),
          item('icon', 2, 'Beta', { added: { patch: '9.2' } }),
          item('icon', 3, 'Alpha', { added: { patch: '9.2' } }),
          item('icon', 4, 'Old', { added: { patch: '3.6', atLatest: true } }),
          item('icon', 5, 'Unknown B'),
          item('icon', 6, 'Unknown A'),
          item('icon', 7, 'Ranked', { added: { patch: '16.23' } }),
        ],
      },
    };
    const draft = place(newDraft(cat, 'icons'), 7, 't1');
    expect(ids(pool(draft, cat, { sort: 'newest' }))).toEqual([1, 3, 2, 4, 6, 5]);
    expect(ids(pool(draft, cat, { sort: 'oldest' }))).toEqual([4, 3, 2, 1, 6, 5]);
    expect(draft.tiers[0]?.items).toEqual([7]);
    const label = (id: number) => {
      const v = resolveCard(cat, draft, id);
      const r = v.available ? releaseOf(cat, v) : null;
      return r && releaseLabel(r);
    };
    expect(label(4)).toBe('Added in or before patch 3.6');
    expect(label(7)).toBe('Added in patch 26.23');
    expect(label(5)).toBeNull();
  });

  it('a stored draft is restored as is; an object that left the catalog keeps its place', () => {
    const ranked = place(place(newDraft(catalog, 'icons'), 0, 't1'), 1000, 't2');
    const stored = JSON.parse(JSON.stringify(toStored(ranked))) as unknown;
    const back = migrateDraft('icons:all', stored, catalog);
    expect(back).toMatchObject({ ok: true, report: { ranked: 2, repaired: 0, unavailable: 0, changed: false } });
    const without: Catalog = { ...catalog, collectibles: { patch: '16.24', icon: [item('icon', 1000, 'x'), item('icon', 9000, 'New icon')] } };
    const later = migrateDraft('icons:all', stored, without);
    if (!later.ok) throw new Error('not restored');
    expect(later.draft.tiers[0]?.items).toEqual([0]);
    expect(later.report.unavailable).toBe(1);
    expect(ids(pool(later.draft, without))).toEqual([9000]);
  });

  it('cards and exported images show the name and the whole illustration', () => {
    const d: Draft = place(newDraft(catalog, 'icons'), 1000, 't1');
    const card = resolveCard(catalog, d, 1000);
    if (!card.available) throw new Error('unavailable');
    expect(cardText('icons', card)).toMatchObject({ title: '2016 LCL Hard Random', subtitle: 'Rare', year: null });
    expect(cardLabel('icons', card, 'Unranked')).toBe('2016 LCL Hard Random, Rare, Unranked');
    expect(cardTitle('icons', card)).toBe('2016 LCL Hard Random — Rare');
    expect(cardImage(card)).toMatchObject({ square: true, src: expect.stringContaining('/16.23/plugins/') as string });
    const model = exportModel(catalog, d, 'https://example.test/');
    expect(model.heading).toBe('SUMMONER ICONS');
    expect(model.tiers[0]?.cards[0]).toMatchObject({ contain: true, title: '2016 LCL Hard Random' });
    const bare: Catalog = { ...catalog, collectibles: { patch: '16.23', icon: [item('icon', 5, 'No art', { image: null })] } };
    const noArt = resolveCard(bare, newDraft(bare, 'icons'), 5);
    expect(noArt.available && cardImage(noArt).src).toBeNull();
  });
});

describe('release date sorts (T19)', () => {
  const index = indexCatalog(skins);
  const of = (id: number) => (index.skinsOf.get(id) ?? []).filter((s) => !s.isBase).map((s) => s.id);
  const [a, b, c, d] = of(FIZZ) as [number, number, number, number];
  const base = index.baseOf.get(FIZZ)?.id as number;
  const dated: Catalog = {
    ...skins,
    releases: {
      schemaVersion: 1,
      patches: [
        { patch: '10.1', date: '2020-01-08', skins: [a, b] },
        { patch: '26.1', date: '2026-01-07', skins: [c] },
      ],
      champions: { [String(FIZZ)]: '2011-11-15' },
    },
  };
  const name = (id: number): string => index.skins.get(id)?.name ?? '';
  const [first, second] = [a, b].sort((x, y) => new Intl.Collator('en', { sensitivity: 'base', numeric: true }).compare(name(x), name(y))) as [number, number];

  it('is offered in skin modes only when dates are known', () => {
    expect(poolSorts(dated, 'single')).toEqual(expect.arrayContaining(['newest', 'oldest']));
    expect(poolSorts(skins, 'single')).not.toContain('newest');
  });

  it('newest and oldest first: equal dates by name, unknown dates last in both directions', () => {
    const draft = newDraft(dated, 'single', [FIZZ]);
    const newest = keys(pool(draft, dated, { sort: 'newest' }));
    const oldest = keys(pool(draft, dated, { sort: 'oldest' }));
    expect(newest.slice(0, 4)).toEqual([c, first, second, base]);
    expect(oldest.slice(0, 4)).toEqual([base, first, second, c]);
    expect(newest.indexOf(d)).toBeGreaterThan(3);
    // Les dates inconnues ont le même ordre (par nom) dans les deux sens.
    expect(newest.slice(4)).toEqual(oldest.slice(4));
  });

  it('a base skin has its champion’s date (the day), a skin its patch', () => {
    const draft = newDraft(dated, 'single', [FIZZ]);
    const at = (key: number) => {
      const v = resolveCard(dated, draft, key);
      return v.available ? releaseOf(dated, v) : null;
    };
    expect(at(base)).toEqual({ kind: 'released', date: '2011-11-15', patch: null });
    expect(at(c)).toEqual({ kind: 'released', date: '2026-01-07', patch: '26.1' });
    expect(at(d)).toBeNull();
    expect(releaseLabel({ kind: 'released', date: '2026-01-07', patch: '26.1' })).toBe('Patch 26.1');
    expect(releaseLabel({ kind: 'released', date: '2011-11-15', patch: null })).toBe('Released 15 Nov 2011');
  });

  it('Best uses the chosen skin: changing it moves an unranked card, never a ranked one', () => {
    const swainSkin = of(SWAIN)[0] as number;
    const cat: Catalog = {
      ...dated,
      releases: {
        schemaVersion: 1,
        patches: [{ patch: '12.1', date: '2022-01-05', skins: [swainSkin] }, { patch: '26.1', date: '2026-01-07', skins: [c] }],
        champions: { [String(FIZZ)]: '2011-11-15', [String(SWAIN)]: '2010-10-05' },
      },
    };
    const start = newDraft(cat, 'best');
    expect(keys(pool(start, cat, { sort: 'oldest' })).slice(0, 2)).toEqual([SWAIN, FIZZ]);
    expect(keys(pool(chooseSkin(start, cat, SWAIN, swainSkin), cat, { sort: 'oldest' })).slice(0, 2)).toEqual([FIZZ, SWAIN]);
    const ranked = place(place(start, SWAIN, 't1'), FIZZ, 't1');
    const changed = chooseSkin(ranked, cat, SWAIN, swainSkin);
    pool(changed, cat, { sort: 'newest' });
    expect(changed.tiers[0]?.items).toEqual([SWAIN, FIZZ]);
  });
});

describe('items mode (T22)', () => {
  const info = (now: string[], modes: Record<string, string>, last = '16.23') => ({ item: { now, modes, last } });
  const items: Catalog = {
    ...skins,
    collectibles: {
      patch: '16.23',
      item: [
        item('item', 11, 'Infinity Edge', { image: '16.23.1/img/item/3031.png', added: { patch: '3.6', atLatest: true }, ...info(['sr', 'aram', 'arena'], { sr: '16.23', aram: '16.23', arena: '16.23', dominion: '8.6' }) }),
        item('item', 12, 'Sightstone', { image: '16.23.1/img/item/772049.png', ...info(['classic'], { sr: '8.1', aram: '6.4', classic: '16.23' }) }),
        item('item', 13, 'Goredrinker', { image: '13.24.1/img/item/6630.png', ...info([], { sr: '13.24', aram: '13.24' }, '13.24') }),
        item('item', 14, 'Lucky Urf Statue', { image: null, ...info([], {}, '9.2') }),
        // Mode ajouté après cette page : ignoré dans l'étiquette, sans erreur.
        item('item', 15, 'Future Thing', { ...info(['sr', 'future-mode'], { sr: '16.23', 'future-mode': '16.23' }) }),
      ],
    },
  };
  const draft = newDraft(items, 'items');
  const names = (o: Parameters<typeof pool>[2]) => (pool(draft, items, o).groups[0]?.items ?? []).map((c) => (c.kind === 'skin' ? '' : c.item.name));

  it('opens as an unscoped mode keyed by item card', () => {
    expect(draftKey(canonicalize(items, 'items'))).toBe('items:all');
    expect(parseDraftKey('items:all')).toMatchObject({ mode: 'items' });
    expect(draft.title).toBe('My Items');
    expect(rankedKeys(draft)).toEqual([]);
  });

  it('Mode and Period filters: this patch, deleted, all; items without a mode only without a mode filter', () => {
    expect(names({})).toEqual(['Future Thing', 'Goredrinker', 'Infinity Edge', 'Lucky Urf Statue', 'Sightstone']);
    expect(names({ period: 'now' })).toEqual(['Future Thing', 'Infinity Edge', 'Sightstone']);
    expect(names({ period: 'deleted' })).toEqual(['Goredrinker', 'Lucky Urf Statue']);
    expect(names({ itemMode: 'aram', period: 'now' })).toEqual(['Infinity Edge']);
    expect(names({ itemMode: 'aram', period: 'deleted' })).toEqual(['Goredrinker', 'Sightstone']);
    expect(names({ itemMode: 'sr' })).toEqual(['Future Thing', 'Goredrinker', 'Infinity Edge', 'Sightstone']);
    expect(names({ itemMode: 'dominion', period: 'now' })).toEqual([]);
    expect(names({ itemMode: 'dominion', period: 'deleted' })).toEqual(['Infinity Edge']);
  });

  it('cards show their current modes or their removal, in the visible text and the accessible name; Data Dragon icons', () => {
    const view = (key: number) => {
      const c = resolveCard(items, draft, key);
      if (!c.available) throw new Error('unavailable');
      return c;
    };
    expect(cardText('items', view(11))).toMatchObject({ title: 'Infinity Edge', subtitle: 'SR · ARAM · Arena', name: 'Infinity Edge, SR · ARAM · Arena' });
    expect(cardText('items', view(13)).subtitle).toBe('Removed after patch 13.24');
    expect(cardText('items', view(15)).subtitle).toBe('SR');
    expect(cardLabel('items', view(11), 'Unranked')).toBe('Infinity Edge, SR · ARAM · Arena, Unranked');
    expect(cardTitle('items', view(12))).toBe('Sightstone — Classic');
    expect(cardImage(view(11))).toEqual({ src: 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/item/3031.png', width: 64, height: 64, square: true });
    expect(releaseLabel(releaseOf(items, view(11)) ?? { kind: 'added', patch: '0.0', atLatest: false })).toBe('Added in or before patch 3.6');
    expect(poolSorts(items, 'items')).toEqual(['az', 'za', 'newest', 'oldest']);
  });
});
