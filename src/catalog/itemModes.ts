// T22 — Modes de jeu des objets (docs/catalogue.md §11). TS pur, partagé par les scripts et l'application.
// Une carte Data Dragon (`maps` de item.json) donne un mode ; plusieurs cartes peuvent donner le même (ARAM et
// Butcher's Bridge). ARAM: Mayhem n'a pas de carte à lui : il est compté dans ARAM.

/** Clés de mode, dans l'ordre du filtre : modes du client actuel d'abord, puis les anciens modes, du plus récent au plus ancien. */
export const ITEM_MODES = [
  'sr',
  'aram',
  'arena',
  'classic',
  'brawl',
  'swarm',
  'nexus-blitz',
  'twisted-treeline',
  'odyssey',
  'overcharge',
  'invasion',
  'dominion',
  'dark-star',
  'nexus-siege',
] as const;
export type ItemMode = (typeof ITEM_MODES)[number];

export const ITEM_MODE_LABELS: Readonly<Record<ItemMode, string>> = {
  sr: "Summoner's Rift",
  aram: 'ARAM',
  arena: 'Arena',
  classic: 'Classic Rift',
  brawl: 'Brawl',
  swarm: 'Swarm',
  'nexus-blitz': 'Nexus Blitz',
  'twisted-treeline': 'Twisted Treeline',
  odyssey: 'Odyssey',
  overcharge: 'Overcharge',
  invasion: 'Invasion',
  dominion: 'Dominion',
  'dark-star': 'Dark Star',
  'nexus-siege': 'Nexus Siege',
};

/** Étiquette courte des cartes (« SR · ARAM · Arena »). */
export const ITEM_MODE_SHORT: Readonly<Record<ItemMode, string>> = {
  ...ITEM_MODE_LABELS,
  sr: 'SR',
  classic: 'Classic',
  'twisted-treeline': 'TT',
};

/**
 * Carte Data Dragon → mode. 1 : ancienne Faille (avant 2014) ; 14 : Butcher's Bridge (ARAM) ; 453 : Classic Rift ;
 * 8 : Crystal Scar ; 10 : Twisted Treeline ; 16 : Cosmic Ruins ; 18 : Valoran City Park ; 19 : Substructure 43 ;
 * 20 : Crash Site ; 21 : Nexus Blitz ; 33 : Swarm ; 35 : The Bandlewood. TFT (22) et les cartes inconnues sont ignorées.
 */
export const MAP_MODES: Readonly<Record<string, ItemMode>> = {
  '1': 'sr',
  '11': 'sr',
  '12': 'aram',
  '14': 'aram',
  '30': 'arena',
  '453': 'classic',
  '8': 'dominion',
  '10': 'twisted-treeline',
  '16': 'dark-star',
  '18': 'invasion',
  '19': 'overcharge',
  '20': 'odyssey',
  '21': 'nexus-blitz',
  '33': 'swarm',
  '35': 'brawl',
};

/** Modes du client actuel (16.23) : les autres sont « retired » dans le filtre. */
export const CURRENT_ITEM_MODES: readonly ItemMode[] = ['sr', 'aram', 'arena', 'classic'];

export const isItemMode = (v: string): v is ItemMode => (ITEM_MODES as readonly string[]).includes(v);
