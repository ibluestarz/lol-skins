// T09 — État temporaire de la barre de la réserve (jamais stocké dans le brouillon).
import type { ChampionGender } from '../catalog/genders.ts';
import type { ItemPeriod, PoolOptions, PoolRarityFilter } from '../domain/index.ts';

/** Options de la réserve, toutes remplies : l'état temporaire de l'éditeur (jamais stocké, T09). */
export type PoolState = Required<Pick<PoolOptions, 'search' | 'sort' | 'group' | 'teams'>> & {
  readonly rarity: PoolRarityFilter | null;
  readonly gender: ChampionGender | null;
  /** Mode Items (T22) : mode de jeu et période. */
  readonly itemMode: string | null;
  readonly period: ItemPeriod;
};

export const DEFAULT_POOL_STATE: PoolState = { search: '', sort: 'az', group: 'none', rarity: null, gender: null, teams: false, itemMode: null, period: 'all' };

/** Un filtre réduit-il la réserve (recherche, rareté, genre, équipes, mode ou période) ? Le tri et le groupement ne filtrent rien. */
export const isFiltering = (s: PoolState): boolean =>
  s.search.trim() !== '' || s.rarity !== null || s.gender !== null || s.teams || s.itemMode !== null || s.period !== 'all';
