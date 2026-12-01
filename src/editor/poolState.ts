// T09 — État temporaire de la barre de la réserve (jamais stocké dans le brouillon).
import type { ChampionGender } from '../catalog/genders.ts';
import type { PoolOptions, PoolRarityFilter } from '../domain/index.ts';

/** Options de la réserve, toutes remplies : l'état temporaire de l'éditeur (jamais stocké, T09). */
export type PoolState = Required<Pick<PoolOptions, 'search' | 'sort' | 'group' | 'teams'>> & {
  readonly rarity: PoolRarityFilter | null;
  readonly gender: ChampionGender | null;
};

export const DEFAULT_POOL_STATE: PoolState = { search: '', sort: 'az', group: 'none', rarity: null, gender: null, teams: false };

/** Un filtre réduit-il la réserve (recherche, rareté, genre ou équipes) ? Le tri et le groupement ne filtrent rien. */
export const isFiltering = (s: PoolState): boolean => s.search.trim() !== '' || s.rarity !== null || s.gender !== null || s.teams;
