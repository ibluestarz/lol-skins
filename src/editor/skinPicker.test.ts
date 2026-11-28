import { describe, expect, it } from 'vitest';
import { catalog, FIZZ, SWAIN } from '../domain/__fixtures__/catalog.ts';
import { chooseSkin, type Draft, indexCatalog, newDraft } from '../domain/index.ts';
import { choiceMessage, currentSkinId, pickerOptions } from './skinPicker.ts';

const best = (): Draft => newDraft(catalog, 'best');
const CRYSTAL_ROSE = 50012;

describe('pickerOptions', () => {
  it('lists the base first, then every skin by num', () => {
    const options = pickerOptions(catalog, SWAIN);
    const skins = indexCatalog(catalog).skinsOf.get(SWAIN) ?? [];
    expect(options).toHaveLength(skins.length);
    expect(options[0]?.label).toBe('Swain — Base skin');
    expect(options[0]?.rarityLabel).toBe('Base skin');
    expect(options[0]?.rarity).toBeNull();
    const nums = options.slice(1).map((o) => o.skin.num);
    expect(nums).toEqual([...nums].sort((a, b) => a - b));
    expect(options.slice(1).every((o) => !o.skin.isBase)).toBe(true);
  });

  it('gives the full name, the rarity and the listed skin line names (prototype: not Legacy, not below the threshold)', () => {
    const rose = pickerOptions(catalog, SWAIN).find((o) => o.skin.id === CRYSTAL_ROSE);
    // Crystal Rose (4 champions) n'est pas proposée : elle n'apparaît pas dans l'aperçu.
    expect(rose).toMatchObject({ label: 'Crystal Rose Swain', rarity: 'epic', rarityLabel: 'Epic', families: [] });
    expect(pickerOptions(catalog, SWAIN).find((o) => o.skin.id === 50011)?.families).toEqual(['Hextech']);
    // Standard : pas de gemme, mais un libellé.
    expect(pickerOptions(catalog, SWAIN).find((o) => o.skin.id === 50001)?.rarityLabel).toBe('Standard');
  });

  it('is empty for an unknown champion', () => {
    expect(pickerOptions(catalog, 999)).toEqual([]);
  });
});

describe('currentSkinId', () => {
  it('is the base until a skin is chosen, then the choice', () => {
    expect(currentSkinId(catalog, best(), SWAIN)).toBe(50000);
    expect(currentSkinId(catalog, chooseSkin(best(), catalog, SWAIN, CRYSTAL_ROSE), SWAIN)).toBe(CRYSTAL_ROSE);
  });

  it('falls back to the base for a choice of another champion, and to null without a champion', () => {
    const broken = { ...best(), choice: { [SWAIN]: FIZZ * 1000 + 1 } };
    expect(currentSkinId(catalog, broken, SWAIN)).toBe(50000);
    expect(currentSkinId(catalog, best(), 999)).toBeNull();
  });
});

describe('texts', () => {
  it('says the position did not change', () => {
    expect(choiceMessage('Swain', { isBase: false, name: 'Crystal Rose Swain' }, 'S, 1 of 2')).toBe(
      'Swain now shows Crystal Rose Swain. Position unchanged: S, 1 of 2.',
    );
    expect(choiceMessage('Fizz', { isBase: true, name: 'Base skin' }, 'Unranked')).toBe('Fizz now shows Base skin. Position unchanged: Unranked.');
  });
});
