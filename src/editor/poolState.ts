// T09 — État temporaire de la barre de la réserve (jamais stocké dans le brouillon).
import type { PoolOptions, PoolRarityFilter } from '../domain/index.ts';

/** Options de la réserve, toutes remplies : l'état temporaire de l'éditeur (jamais stocké, T09). */
export type PoolState = Required<Pick<PoolOptions, 'search' | 'sort' | 'group'>> & { readonly rarity: PoolRarityFilter | null };

export const DEFAULT_POOL_STATE: PoolState = { search: '', sort: 'az', group: 'none', rarity: null };

/** Un filtre réduit-il la réserve (recherche ou rareté) ? Le tri et le groupement ne filtrent rien. */
export const isFiltering = (s: PoolState): boolean => s.search.trim() !== '' || s.rarity !== null;
