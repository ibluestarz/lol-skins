import { describe, expect, it } from 'vitest';
import { catalog, FIZZ, SWAIN } from '../domain/__fixtures__/catalog.ts';
import { type CardKey, type Draft, indexCatalog, newDraft, place, pool, resolveCard } from '../domain/index.ts';
import { cardLabel, cardText, familyBadge, initials } from './cardText.ts';
import {
  cardDndId,
  commitDrop,
  containerOf,
  describePlace,
  describePosition,
  isBounce,
  leave,
  parseDndId,
  POOL_DND_ID,
  positionOf,
  previewOver,
  tierDndId,
} from './dnd.ts';

const multi = (): Draft => newDraft(catalog, 'multi', [FIZZ, SWAIN]);
/** S = [a, b, c, d] (skins de Swain). */
const withS = (keys: CardKey[] = [50001, 50002, 50003, 50004]): Draft => keys.reduce((d, k) => place(d, k, 't1'), multi());
const S = (d: Draft) => d.tiers[0]?.items;
const A = (d: Draft) => d.tiers[1]?.items;
const card = (key: CardKey) => ({ kind: 'card', key }) as const;

describe('dnd ids', () => {
  it('round-trips card, tier and pool ids', () => {
    expect(parseDndId(cardDndId(50001))).toEqual({ kind: 'card', key: 50001 });
    expect(parseDndId(tierDndId('t3'))).toEqual({ kind: 'tier', tierId: 't3' });
    expect(parseDndId(POOL_DND_ID)).toEqual({ kind: 'pool' });
  });

  it('rejects anything else', () => {
    for (const id of [null, undefined, 7, 'card:', 'card:x', 'tier:', 'nope']) expect(parseDndId(id)).toBeNull();
  });
});

describe('previewOver (drag over another container)', () => {
  it('inserts before the hovered card, or after it', () => {
    const d = place(withS(), 50005, 't2');
    expect(S(previewOver(d, 50005, card(50002), false))).toEqual([50001, 50005, 50002, 50003, 50004]);
    expect(S(previewOver(d, 50005, card(50002), true))).toEqual([50001, 50002, 50005, 50003, 50004]);
    expect(A(previewOver(d, 50005, card(50002), false))).toEqual([]);
  });

  it('brings a pool card into a tier, last when over the tier itself', () => {
    const d = withS();
    expect(S(previewOver(d, 50006, card(50001), false))).toEqual([50006, 50001, 50002, 50003, 50004]);
    expect(A(previewOver(d, 50006, { kind: 'tier', tierId: 't2' }, false))).toEqual([50006]);
  });

  it('sends a ranked card back to the pool over the pool or a pool card', () => {
    const d = withS();
    expect(S(previewOver(d, 50002, { kind: 'pool' }, false))).toEqual([50001, 50003, 50004]);
    expect(S(previewOver(d, 50002, card(50009), false))).toEqual([50001, 50003, 50004]);
  });

  it('leaves the draft untouched inside the same container or over an unknown tier', () => {
    const d = withS();
    expect(previewOver(d, 50001, card(50003), false)).toBe(d);
    expect(previewOver(d, 50006, card(50007), false)).toBe(d);
    expect(previewOver(d, 50001, { kind: 'tier', tierId: 'gone' }, false)).toBe(d);
  });
});

describe('commitDrop', () => {
  it('reorders within a tier with arrayMove semantics (final index)', () => {
    const d = withS();
    expect(S(commitDrop(d, 50001, card(50003)))).toEqual([50002, 50003, 50001, 50004]);
    expect(S(commitDrop(d, 50004, card(50001)))).toEqual([50004, 50001, 50002, 50003]);
  });

  it('is a no-op on itself, on its own tier, without a target or on an unknown tier', () => {
    const d = withS();
    expect(commitDrop(d, 50002, card(50002))).toBe(d);
    expect(commitDrop(d, 50002, { kind: 'tier', tierId: 't1' })).toBe(d);
    expect(commitDrop(d, 50002, null)).toBe(d);
    expect(commitDrop(d, 50002, { kind: 'tier', tierId: 'gone' })).toBe(d);
  });

  it('unranks on the pool and still moves across containers without a preview', () => {
    const d = withS();
    expect(containerOf(commitDrop(d, 50002, { kind: 'pool' }), 50002)).toEqual({ kind: 'pool' });
    expect(A(commitDrop(d, 50002, { kind: 'tier', tierId: 't2' }))).toEqual([50002]);
  });

  it('never changes the tiers when only the pool view changes (T08 step 5)', () => {
    const d = withS();
    const before = JSON.stringify(d.tiers);
    for (const sort of ['az', 'za', 'skins', 'skin', 'rarity'] as const) pool(d, catalog, { sort, search: 'swain', group: 'champion' });
    expect(JSON.stringify(d.tiers)).toBe(before);
  });
});

describe('positions', () => {
  it('describes a ranked card and an unranked one', () => {
    const d = withS();
    expect(positionOf(d, 50002)).toEqual({ tierId: 't1', label: 'S', rank: 2, size: 4 });
    expect(describePosition(d, 50002)).toBe('S, 2 of 4');
    expect(describePlace(d, 50004)).toBe('tier S, position 4 of 4');
    expect(positionOf(d, 50009)).toBeNull();
    expect(describePosition(d, 50009)).toBe('Unranked');
    expect(describePlace(d, 50009)).toBe('Unranked');
  });
});

describe('cardText', () => {
  const view = (d: Draft, key: CardKey) => {
    const v = resolveCard(catalog, d, key);
    if (!v.available || v.kind !== 'skin') throw new Error(`unavailable ${key}`);
    return v;
  };

  it('names a skin by its skin name and a base by its champion', () => {
    const d = multi();
    const base = view(d, 50000);
    expect(cardText('multi', base)).toMatchObject({ title: 'Swain', subtitle: 'Base skin', rarity: null, name: 'Swain, Base skin', short: 'Swain (base skin)' });
    const skin = view(d, 50001);
    const t = cardText('multi', skin);
    expect(t.title).toBe(skin.skin.name);
    // T09 étape 6 : la rareté est le sous-titre d'une carte de skin (Rare et Standard compris).
    expect(t.subtitle).toBe(t.rarityLabel);
    expect(t.subtitle).not.toBeNull();
    expect(t.short).toBe(skin.skin.name);
    expect(t.rarity).toBe(skin.skin.rarityId);
  });

  it('names a best card by its champion with the chosen skin as subtitle', () => {
    let d = newDraft(catalog, 'best');
    expect(cardText('best', view(d, SWAIN))).toMatchObject({ title: 'Swain', subtitle: 'Base skin', rarityLabel: null, short: 'Swain' });
    const mythic = indexCatalog(catalog).skinsOf.get(SWAIN)?.find((s) => s.rarityId !== null && !s.isBase);
    if (!mythic) throw new Error('no Swain skin with a rarity');
    d = { ...d, choice: { [SWAIN]: mythic.id } };
    expect(cardText('best', view(d, SWAIN))).toMatchObject({ title: 'Swain', subtitle: mythic.name, rarity: mythic.rarityId });
  });

  it('builds the accessible name: name, rarity, place', () => {
    const d = multi();
    expect(cardLabel('multi', view(d, 50000), 'Unranked')).toBe('Swain, Base skin, Unranked');
    const skin = view(d, 50001);
    const rarity = cardText('multi', skin).rarityLabel;
    expect(cardLabel('multi', skin, 'tier S, position 1 of 2')).toBe([skin.skin.name, rarity, 'tier S, position 1 of 2'].filter(Boolean).join(', '));
    expect(cardLabel('multi', { key: 999_999, available: false }, 'Unranked')).toBe('Unavailable entry, Unranked');
    expect(cardLabel('multi', skin, 'Unranked', 'Star Guardian')).toBe(['Star Guardian', skin.skin.name, rarity, 'Unranked'].filter(Boolean).join(', '));
  });

  it('family badge: the checked families of the skin, joined by " · " (mockup)', () => {
    const fams = [
      { id: 'project', name: 'PROJECT' },
      { id: 'star-guardian', name: 'Star Guardian' },
    ];
    expect(familyBadge(['star-guardian'], fams)).toBe('Star Guardian');
    expect(familyBadge(['project', 'star-guardian', 'x'], fams)).toBe('PROJECT · Star Guardian');
    expect(familyBadge(['x'], fams)).toBeNull();
  });

  it('builds fallback initials', () => {
    expect(initials('Twisted Fate')).toBe('TF');
    expect(initials("Kai'Sa")).toBe('KS');
    expect(initials('Swain')).toBe('SW');
  });
});

describe('bounce guard (01/12)', () => {
  const tier = (tierId: string) => ({ kind: 'tier', tierId }) as const;
  const at = { x: 400, y: 80 };

  it('refuses a container left since the pointer last moved, over any number of steps', () => {
    const one = leave(null, at, tier('t4'));
    expect(isBounce(one, at, tier('t4'))).toBe(true);
    expect(isBounce(one, at, tier('t3'))).toBe(false);
    const two = leave(one, at, tier('t3'));
    expect(isBounce(two, at, tier('t4'))).toBe(true);
    expect(isBounce(two, at, tier('t3'))).toBe(true);
    expect(isBounce(two, at, { kind: 'pool' })).toBe(false);
    expect(isBounce(leave(two, at, { kind: 'pool' }), at, { kind: 'pool' })).toBe(true);
  });

  it('allows everything again once the pointer moves, and starts a new trail', () => {
    const one = leave(null, at, tier('t4'));
    const moved = { x: 400, y: 81 };
    expect(isBounce(one, moved, tier('t4'))).toBe(false);
    expect(leave(one, moved, tier('t3'))).toEqual({ point: moved, left: [tier('t3')] });
    expect(isBounce(null, at, tier('t4'))).toBe(false);
  });
});
