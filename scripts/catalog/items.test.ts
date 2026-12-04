import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ITEM_MODES } from '../../src/catalog/itemModes.ts';
import {
  buildItems,
  cleanItemName,
  formatItemHistory,
  groupOf,
  ITEM_HISTORY_PATH,
  ITEM_RULES_PATH,
  type ItemHistory,
  ItemHistorySchema,
  itemKey,
  type ItemRules,
  ItemRulesSchema,
  plainName,
  recordItems,
  scanItems,
  type ScannedItem,
  updateItemHistory,
} from './items.ts';
import { REPO_ROOT } from './test-helpers.ts';

const empty: ItemHistory = { $comment: '', scanned: null, gaps: [], ids: {} };
const rules: ItemRules = {
  $comment: '',
  strip: ['%i:[^%]*%', ' \\((?:Melee Only|Trinket)\\)$'],
  aliases: { 'Ninja Tabi': 'Plated Steelcaps' },
  exclude: { names: ['Recall'], patterns: ['\\bQuest\\b'], ids: [9] },
  modes: [{ ids: [3513], mode: 'sr', why: 'test' }],
};
/** Archive : `[id, nom, modes]`, complétée jusqu'à 100 objets (seuil d'une archive cassée). */
const snap = (patch: string, items: [number, string, ScannedItem['modes']][]) => {
  const map = new Map<number, ScannedItem>(items.map(([id, name, modes]) => [id, { name, modes }]));
  for (let i = 0; map.size < 100; i++) map.set(500000 + i, { name: `Filler ${i}`, modes: ['sr'] });
  return { patch, version: `${patch}.1`, items: map };
};
const byName = (h: ItemHistory, r = rules) => new Map(buildItems(h, r).map((i) => [i.name, i]));

describe('items: reading Data Dragon (T22)', () => {
  it('uses `basic.maps` defaults before 5.18, explicit maps after; ignores unknown maps, TFT and text keys', () => {
    const raw = {
      basic: { maps: { 1: true, 8: true, 10: true, 12: true } },
      data: {
        3031: { name: 'Infinity Edge', maps: { 8: false } },
        3340: { name: 'Warding Totem (Trinket)', maps: { 22: true, 99: true } },
        TalentReaperItem: { name: 'x' },
      },
    };
    expect([...scanItems(raw, '5.17')]).toEqual([
      [3031, { name: 'Infinity Edge', modes: ['sr', 'aram', 'twisted-treeline'] }],
      [3340, { name: 'Warding Totem (Trinket)', modes: ['sr', 'aram', 'twisted-treeline', 'dominion'] }],
    ]);
    expect(scanItems(raw, '5.18').get(3340)?.modes).toEqual([]);
  });

  it('Classic Rift items (77xxxx) count for Classic only; names lose tags and entities', () => {
    const raw = { data: { 773031: { name: 'Infinity <b>Edge</b>', maps: { 12: true, 453: true } } } };
    expect(scanItems(raw, '16.23').get(773031)).toEqual({ name: 'Infinity Edge', modes: ['classic'] });
    expect(plainName('Doran&#39;s  Blade &amp; Co')).toBe("Doran's Blade & Co");
  });
});

describe('items: history', () => {
  it('extends a segment while the name holds, even across an absence; a new name opens a new segment; broken archives are gaps', () => {
    const h = recordItems(empty, [
      snap('9.1', [[3047, 'Ninja Tabi', ['sr', 'aram']]]),
      snap('9.2', []),
      { patch: '9.3', version: '9.3.1', items: null },
      snap('9.4', [[3047, 'Ninja Tabi', ['sr']]]),
      snap('9.5', [[3047, 'Plated Steelcaps', ['sr']]]),
    ]);
    expect(h).toMatchObject({ scanned: '9.5', gaps: ['9.3'] });
    expect(h.ids['3047']).toEqual([
      { name: 'Ninja Tabi', first: '9.1', last: '9.4', version: '9.4.1', modes: { sr: '9.4', aram: '9.1' } },
      { name: 'Plated Steelcaps', first: '9.5', last: '9.5', version: '9.5.1', modes: { sr: '9.5' } },
    ]);
    // Relecture du dernier patch : rien ne change ; un patch plus ancien est ignoré.
    expect(recordItems(h, [snap('9.5', [[3047, 'Plated Steelcaps', ['sr']]])])).toEqual(h);
    expect(recordItems(h, [snap('9.1', [[1, 'Old', ['sr']]])]).ids['1']).toBeUndefined();
  });

  it('reads every patch missed since the last run; 404 is a gap; another failure changes nothing', async () => {
    const history = recordItems(empty, [snap('9.1', [[1, 'A', ['sr']]])]);
    const asked: string[] = [];
    let broken = 404;
    const file = (ids: number[]) => ({ data: Object.fromEntries([...ids, ...Array.from({ length: 100 }, (_, i) => 900 + i)].map((i) => [i, { name: `I${i}`, maps: { 11: true } }])) });
    const fetch = (url: string): Promise<Response> => {
      asked.push(url);
      if (url.endsWith('versions.json')) return Promise.resolve(new Response(JSON.stringify(['9.4.1', '9.3.1', '9.2.1', '9.1.1'])));
      if (url.includes('/9.3.1/')) return Promise.resolve(new Response('', { status: broken }));
      return Promise.resolve(new Response(JSON.stringify(file([1, 2]))));
    };
    const net = { fetch, attempts: 1 };
    const current = { patch: '9.4', version: '9.4.1', items: scanItems(file([1, 2, 4]), '9.4') };
    const next = await updateItemHistory(history, current, net);
    expect(next.scanned).toBe('9.4');
    expect(next.gaps).toEqual(['9.3']);
    expect(next.ids['2']?.[0]).toMatchObject({ first: '9.1', last: '9.4' });
    expect(next.ids['4']?.[0]).toMatchObject({ first: '9.4' });
    broken = 403;
    await expect(updateItemHistory(history, current, net)).rejects.toThrow('403');
    asked.length = 0;
    expect(await updateItemHistory(next, current, net)).toEqual(next);
    expect(asked).toEqual([]);
  });
});

describe('items: cards', () => {
  const h = recordItems(empty, [
    snap('9.1', [
      [3031, 'Infinity Edge', ['sr', 'twisted-treeline']],
      [3047, 'Ninja Tabi', ['sr']],
      [1, 'Recall', ['sr']],
      [2, 'Jungle Quest Reward', ['sr']],
      [9, 'Vanguard', ['sr']],
      [3513, 'Eye of the Herald', []],
      [3001, 'Abyssal Mask', ['sr']],
    ]),
    snap('9.2', [
      [3031, 'Infinity Edge', ['sr', 'aram']],
      [223031, 'Infinity Edge', ['arena']],
      [3047, 'Plated Steelcaps', ['sr']],
      [3513, 'Eye of the Herald', []],
      [3001, 'Evenshroud', ['sr']],
      [7003, '%i:ornnIcon% Turbocharged Hexperiment', ['sr']],
      [223152, 'Hextech Rocketbelt', []],
      [5000, 'Lucky Urf Statue', []],
    ]),
  ]);
  const cards = byName(h);

  it('one card per name: all IDs and modes together, the current shop first, removed modes kept with their last patch', () => {
    expect(cards.get('Infinity Edge')).toMatchObject({
      type: 'item',
      image: '9.2.1/img/item/3031.png',
      added: { patch: '9.1' },
      item: { modes: { sr: '9.2', aram: '9.2', arena: '9.2', 'twisted-treeline': '9.1' }, now: ['sr', 'aram', 'arena'], last: '9.2' },
    });
    expect(Object.keys(cards.get('Infinity Edge')?.item?.modes ?? {})).toEqual(ITEM_MODES.filter((m) => ['sr', 'aram', 'arena', 'twisted-treeline'].includes(m)));
  });

  it('a rename listed in `aliases` keeps one card; an ID given to another item makes two', () => {
    expect(cards.get('Plated Steelcaps')?.added).toEqual({ patch: '9.1' });
    expect(cards.has('Ninja Tabi')).toBe(false);
    expect(cards.get('Abyssal Mask')?.item).toMatchObject({ now: [], last: '9.1' });
    expect(cards.get('Evenshroud')?.item?.now).toEqual(['sr']);
  });

  it('drops technical entries, cleans names, forces listed modes, puts mapless Arena IDs in Arena, keeps items without a mode', () => {
    for (const name of ['Recall', 'Jungle Quest Reward', 'Vanguard']) expect(cards.has(name), name).toBe(false);
    expect(cards.get('Eye of the Herald')?.item?.now).toEqual(['sr']);
    expect(cards.has('Turbocharged Hexperiment')).toBe(true);
    expect(cards.get('Hextech Rocketbelt')?.item?.now).toEqual(['arena']);
    expect(cards.get('Lucky Urf Statue')?.item).toEqual({ modes: {}, now: [], last: '9.2' });
  });

  it('keys come from the group name: stable, positive, and two groups never share one', () => {
    expect(itemKey('infinity edge')).toBe(itemKey(groupOf('Infinity Edge', rules)));
    expect(groupOf("'Your Cut'", rules)).toBe(groupOf('Your Cut', rules));
    expect(groupOf('The Collector', rules)).toBe('collector');
    expect(cleanItemName('Tiamat (Melee Only)', rules)).toBe('Tiamat');
    for (const c of cards.values()) expect(c.id).toBeGreaterThan(0);
  });

  it('the first archive is “at latest”', () => {
    const first = byName(recordItems(empty, [snap('3.6', [[3031, 'Infinity Edge', ['sr']]])]));
    expect(first.get('Infinity Edge')?.added).toEqual({ patch: '3.6', atLatest: true });
  });
});

describe('items: versioned data', () => {
  it('history and rules are valid and formatted; spot checks against the game', async () => {
    const text = await readFile(join(REPO_ROOT, ITEM_HISTORY_PATH), 'utf8');
    const history = ItemHistorySchema.parse(JSON.parse(text));
    expect(formatItemHistory(history)).toBe(text);
    const real = ItemRulesSchema.parse(JSON.parse(await readFile(join(REPO_ROOT, ITEM_RULES_PATH), 'utf8')));
    const all = buildItems(history, real);
    const get = (name: string) => all.find((i) => i.name === name);
    // Relevés à la main (04/12/2026) : toujours vrais quelle que soit la suite de l'historique.
    expect(get('Infinity Edge')?.added).toEqual({ patch: '3.6', atLatest: true });
    expect(get('Infinity Edge')?.item?.modes).toMatchObject({ 'twisted-treeline': '10.3', dominion: '8.6', odyssey: '8.21' });
    expect(get('Sightstone')?.item?.modes).toMatchObject({ sr: '8.1' });
    expect(get('Goredrinker')?.item?.modes).toMatchObject({ sr: '13.24' });
    expect(get('Navori Flickerblades')?.added).toEqual({ patch: '10.23' });
    expect(get('Ninja Tabi')).toBeUndefined();
    for (const name of ['Recall', 'Stat Bonus', 'Prismatic Item', 'Turret Plating', 'Jungle Quest']) expect(get(name), name).toBeUndefined();
    expect(all.length).toBeGreaterThan(700);
  });
});
