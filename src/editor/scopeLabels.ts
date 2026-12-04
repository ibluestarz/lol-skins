// Libellés de la barre de périmètre (maquette), partagés avec le squelette de l'éditeur et l'export en image.
import { RARITIES } from '../catalog/schema.ts';
import { type Catalog, indexCatalog, type Selection } from '../domain/index.ts';

export const NOUN = { single: 'Champion', multi: 'Champions', lines: 'Skin lines', rarity: 'Rarities' } as const;
export const EDIT = { single: 'Change champion', multi: 'Edit champions', lines: 'Edit skin lines', rarity: 'Edit rarities' } as const;

export interface ScopeChip {
  readonly id: string | number;
  readonly label: string;
}

const NAME_ORDER = new Intl.Collator('en', { sensitivity: 'base' });

/** Éléments du périmètre, dans l'ordre affiché (pastilles de l'éditeur, sous-titre de l'image exportée). */
export function scopeChips(catalog: Catalog, sel: Selection): ScopeChip[] {
  const index = indexCatalog(catalog);
  switch (sel.mode) {
    case 'full':
    case 'best':
    case 'emotes':
    case 'icons':
    case 'items':
      return [];
    case 'single':
    case 'multi':
      // Ordre du titre (« Fizz + Swain ») et de la maquette : par nom, pas par identifiant (T13).
      return sel.scope
        .map((id) => ({ id, label: index.champions.get(id)?.name ?? String(id) }))
        .sort((a, b) => NAME_ORDER.compare(a.label, b.label));
    case 'lines':
      return sel.scope.map((id) => ({ id, label: index.families.get(id)?.name ?? id }));
    case 'rarity': {
      // Ordre d'affichage du §4 (Transcendent → Standard), pas l'ordre de la clé.
      const chosen = new Set<string>(sel.scope);
      return RARITIES.filter((r) => chosen.has(r.id)).map((r) => ({ id: r.id, label: r.label }));
    }
  }
}

