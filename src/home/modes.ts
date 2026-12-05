// Les huit modes de docs/regles.md §1, tels que présentés à l'accueil.
// Les identifiants (`id`) sont ceux du contrat T01 : les clés de brouillon en dépendent, ne pas les renommer.

import { collectibleImageOf, collectibleImageUrl } from '../catalog/images.ts';
import { type ModeId, MODE_TITLES } from '../domain/model.ts';

export type { ModeId };

export interface ModeInfo {
  id: ModeId;
  /** Nom affiché (UI, anglais), identique à la colonne « Mode (UI) » du contrat. */
  title: string;
  /** Phrase de la carte d'accueil (maquette). */
  blurb: string;
  /** Action de la carte d'accueil (« Open editor », « Choose skin lines »…). */
  action: string;
  /** `edit` : le mode n'a pas de périmètre et ouvre l'éditeur ; `select` : il passe par un sélecteur. */
  entry: 'edit' | 'select';
  /** Emotes ou icônes montrées à la place d'un splash (T19), sur un patch CommunityDragon figé. */
  thumbs?: readonly string[];
  /** Splash Data Dragon `{alias}_{num}`, lié en direct (docs/policy.md Q1). */
  splash: string;
  /** Nom du skin illustré, en étiquette sur la carte. */
  art: string;
  /** Point focal (object-position) de la maquette : cadrage avant la première mesure de la carte. */
  focal: string;
  /** Visage du personnage, en fractions de l'image (T21) : `frameImage` le garde visible, hors du texte. */
  subject?: { readonly x: number; readonly y: number };
  /**
   * Hors téléphone : zoom maximal et point visé propres à la carte (retour du 05/12 : Swain sans zoom, comme avant
   * T21 ; Ahri du bandeau dézoomée et plus basse, la tête entière visible). Le téléphone garde le cadrage commun.
   */
  large?: { readonly maxZoom: number; readonly target?: { readonly x: number; readonly y: number } };
}

const asset = (path: string): string => collectibleImageUrl('16.23', path);
const EMOTE_THUMBS = [
  'assets/loadouts/summoneremotes/flairs/poro_happy_taunt_inventory.png',
  'assets/loadouts/summoneremotes/flairs/penguin_happy_greetings_inventory.png',
  'assets/loadouts/summoneremotes/flairs/em_bee_happy_inventory.png',
  'assets/loadouts/summoneremotes/events/poolparty/em_pool_party_pengu_01_inventory.png',
].map(asset);
const ICON_THUMBS = [28, 23, 7, 9].map((id) => asset(`v1/profile-icons/${id}.jpg`));
/** T22 : Infinity Edge, Rabadon's Deathcap, Warmog's Armor et Deathfire Grasp (de 2013, gardé par Classic Rift), icônes Data Dragon. */
const ITEM_THUMBS = ['16.23.1/img/item/3031.png', '16.23.1/img/item/3089.png', '16.23.1/img/item/3083.png', '16.23.1/img/item/3128.png'].map(
  (path) => collectibleImageOf('item', '16.23', path),
);

/** Ordre et contenu de l'accueil de la maquette (design/claude/LEAGUE OF SKINS.html, « Home ») : grande carte, 2 × 2, bandeau. */
export const MODES: readonly ModeInfo[] = [
  {
    id: 'best',
    title: MODE_TITLES.best,
    blurb: 'One card per champion. Pick your favourite splash art for each, then rank them all.',
    action: 'Open editor',
    entry: 'edit',
    splash: 'Swain_12',
    subject: { x: 0.58, y: 0.14 },
    large: { maxZoom: 1 },
    art: 'Crystal Rose Swain',
    focal: '58% 24%',
  },
  {
    id: 'full',
    title: MODE_TITLES.full,
    blurb: 'Every skin in the game, base skins included, each on its own card.',
    action: 'Open editor',
    entry: 'edit',
    splash: 'Ahri_28',
    subject: { x: 0.6, y: 0.125 },
    art: 'K/DA ALL OUT Ahri',
    focal: '62% 22%',
  },
  {
    id: 'lines',
    title: MODE_TITLES.lines,
    blurb: 'Merge one or more skin lines, like Star Guardian or PROJECT, into one list.',
    action: 'Choose skin lines',
    entry: 'select',
    splash: 'Jinx_4',
    subject: { x: 0.455, y: 0.31 },
    art: 'Star Guardian Jinx',
    focal: '55% 20%',
  },
  {
    id: 'single',
    title: MODE_TITLES.single,
    blurb: 'Every skin of one champion, from base skin to Prestige.',
    action: 'Choose a champion',
    entry: 'select',
    splash: 'Fizz_16',
    subject: { x: 0.54, y: 0.36 },
    art: 'Little Devil Fizz',
    focal: '50% 30%',
  },
  {
    id: 'multi',
    title: MODE_TITLES.multi,
    blurb: 'Pick a few champions and rank all of their skins together.',
    action: 'Choose champions',
    entry: 'select',
    splash: 'Zed_3',
    subject: { x: 0.59, y: 0.41 },
    art: 'PROJECT: Zed',
    focal: '50% 22%',
  },
  {
    id: 'rarity',
    title: MODE_TITLES.rarity,
    blurb: 'Rank every skin of a rarity — all Mythic, Ultimate or Legendary skins.',
    action: 'Choose rarities',
    entry: 'select',
    splash: 'Ahri_85',
    subject: { x: 0.545, y: 0.235 },
    large: { maxZoom: 1, target: { x: 0.6, y: 0.62 } },
    art: 'Risen Legend Ahri',
    focal: '50% 26%',
  },
  // T19 : hors maquette, sur leur propre rangée sous le bandeau.
  {
    id: 'emotes',
    title: MODE_TITLES.emotes,
    blurb: 'Rank every emote in League of Legends, from Poros to esports.',
    action: 'Open editor',
    entry: 'edit',
    splash: '',
    thumbs: EMOTE_THUMBS,
    art: 'Emotes',
    focal: '50% 50%',
  },
  {
    id: 'icons',
    title: MODE_TITLES.icons,
    blurb: 'Rank every summoner icon, old and new, each on its own card.',
    action: 'Open editor',
    entry: 'edit',
    splash: '',
    thumbs: ICON_THUMBS,
    art: 'Summoner Icons',
    focal: '50% 50%',
  },
  {
    id: 'items',
    title: MODE_TITLES.items,
    blurb: 'Rank every item ever sold in League, from today’s shop to long-removed relics.',
    action: 'Open editor',
    entry: 'edit',
    splash: '',
    thumbs: ITEM_THUMBS,
    art: 'Items',
    focal: '50% 50%',
  },
];

const BY_ID = new Map<string, ModeInfo>(MODES.map((m) => [m.id, m]));

export function findMode(id: string | undefined): ModeInfo | undefined {
  return id === undefined ? undefined : BY_ID.get(id);
}

/** Lien de départ depuis l'accueil : Full, Best, Emotes, Summoner Icons et Items ouvrent l'éditeur, les autres leur sélecteur. */
export function modeHref(mode: ModeInfo): string {
  return mode.entry === 'edit' ? `/edit/${mode.id}` : `/select/${mode.id}`;
}

export function splashUrl(mode: ModeInfo): string {
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${mode.splash}.jpg`;
}
