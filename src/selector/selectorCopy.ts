// Textes des sélecteurs (maquette), partagés par la page et son squelette de chargement.
import type { SelectorMode } from './selectorModel.ts';

/** Textes de chaque sélecteur (maquette : Skin Lines / Skin Rarity / Selected Champions selector). */
export const COPY: Record<SelectorMode, { lead: string; searchLabel: string; placeholder: string; listLabel: string; nouns: string; note?: string }> = {
  lines: {
    lead: 'Tick one or more skin lines. Their skins are merged into one tier list, without duplicates.',
    searchLabel: 'Find a skin line',
    placeholder: 'Search skin lines',
    listLabel: 'Skin lines',
    nouns: 'skin lines',
    note: 'Skin lines covering 6 or more different champions are listed, plus K/DA. Counts cover the whole catalog, base skins and chromas excluded. Seasons and sub-lines are merged.',
  },
  single: {
    lead: 'Choose one champion to rank all of their skins, base skin included.',
    searchLabel: 'Find a champion',
    placeholder: 'Search champions',
    listLabel: 'Champions',
    nouns: 'champions',
  },
  multi: {
    lead: 'Tick the champions you want. All their skins go into one tier list; add or remove champions later.',
    searchLabel: 'Find champions',
    placeholder: 'Search champions',
    listLabel: 'Champions',
    nouns: 'champions',
  },
  rarity: {
    lead: 'Tick one or more rarities, for example Mythic, to rank every skin of that rarity. Base skins are not included.',
    searchLabel: 'Find a rarity',
    placeholder: 'Search rarities',
    listLabel: 'Rarities',
    nouns: 'rarities',
    note: 'Rarity comes from the game client data. Skins without a rarity tier are listed as Standard. Base skins are not included; use Single or Selected Champions to rank them.',
  },
};

