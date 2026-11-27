// Les six modes de docs/regles.md §1, tels que présentés à l'accueil.
// Les identifiants (`id`) sont ceux du contrat T01 : les clés de brouillon en dépendent, ne pas les renommer.

export type ModeId = 'full' | 'best' | 'lines' | 'single' | 'multi' | 'rarity';

export interface ModeInfo {
  id: ModeId;
  /** Nom affiché (UI, anglais), identique à la colonne « Mode (UI) » du contrat. */
  title: string;
  /** Phrase courte de la carte d'accueil. */
  blurb: string;
  /** `edit` : le mode n'a pas de périmètre et ouvre l'éditeur ; `select` : il passe par un sélecteur. */
  entry: 'edit' | 'select';
  /** Splash Data Dragon `{alias}_{num}`, lié en direct (docs/policy.md Q1). */
  splash: string;
  /** Point focal du visage (object-position), relevé sur l'image 1215 × 717. */
  focal: string;
}

/** Ordre de lecture de l'accueil : grande carte, puis 2 × 2, puis bandeau. */
export const MODES: readonly ModeInfo[] = [
  {
    id: 'best',
    title: 'Best Skin per Champion',
    blurb: 'Pick each champion’s best skin, then rank them.',
    entry: 'edit',
    splash: 'Ahri_27',
    focal: '61% 18%',
  },
  {
    id: 'full',
    title: 'Full Collection',
    blurb: 'Every skin in the game, base skins included.',
    entry: 'edit',
    splash: 'Ezreal_5',
    focal: '40% 40%',
  },
  {
    id: 'lines',
    title: 'Skin Lines',
    blurb: 'Star Guardian, PROJECT, or any skin line.',
    entry: 'select',
    splash: 'Jinx_4',
    focal: '46% 26%',
  },
  {
    id: 'single',
    title: 'Single Champion',
    blurb: 'Every skin of one champion, base included.',
    entry: 'select',
    splash: 'Fizz_0',
    focal: '82% 24%',
  },
  {
    id: 'multi',
    title: 'Selected Champions',
    blurb: 'The skins of a few champions, side by side.',
    entry: 'select',
    splash: 'Seraphine_1',
    focal: '58% 30%',
  },
  {
    id: 'rarity',
    title: 'Skin Rarity',
    blurb: 'Rank Mythic, Legendary or any other rarity.',
    entry: 'select',
    splash: 'Lux_7',
    focal: '56% 20%',
  },
];

const BY_ID = new Map<string, ModeInfo>(MODES.map((m) => [m.id, m]));

export function findMode(id: string | undefined): ModeInfo | undefined {
  return id === undefined ? undefined : BY_ID.get(id);
}

/** Lien de départ depuis l'accueil : Full et Best ouvrent l'éditeur, les autres leur sélecteur. */
export function modeHref(mode: ModeInfo): string {
  return mode.entry === 'edit' ? `/edit/${mode.id}` : `/select/${mode.id}`;
}

export function splashUrl(mode: ModeInfo): string {
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${mode.splash}.jpg`;
}
