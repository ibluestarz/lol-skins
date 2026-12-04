// T08 — Textes d'une carte : nom visible (deux lignes), sous-titre et rareté.
// TS pur (vérifié aussi par tsconfig.node.json).

import { isItemMode, ITEM_MODE_SHORT } from '../catalog/itemModes.ts';
import { riotPatchName } from '../catalog/patchName.ts';
import { RARITIES } from '../catalog/schema.ts';
import type { CardView, ModeId, RarityId, Release, UnavailableCard } from '../domain/index.ts';

const RARITY_LABEL = new Map<RarityId, string>(RARITIES.map((r) => [r.id, r.label]));

/**
 * Année d'une réédition, en fin de nom (« Prestige K/DA Kai'Sa (2022) ») : affichée en pastille sur l'illustration
 * (demande du 29/11) ; le nom visible s'en passe, le nom accessible la garde.
 */
export function splitYear(name: string): { readonly name: string; readonly year: string | null } {
  const m = /^(.*\S)\s*\(((?:19|20)\d\d)\)$/.exec(name);
  return m ? { name: m[1] as string, year: m[2] as string } : { name, year: null };
}

export interface CardText {
  /** Nom principal, sur deux lignes au plus (sans l'année d'une réédition, voir `year`). */
  readonly title: string;
  /** Année d'une réédition (« 2022 »), affichée en pastille sur l'illustration ; `null` sinon. */
  readonly year: string | null;
  /** Ligne secondaire : « Base skin », en `best` le skin choisi, sinon la rareté du skin (T09 étape 6). */
  readonly subtitle: string | null;
  /** Rareté affichée (`null` pour une base ou une rareté inconnue). */
  readonly rarity: RarityId | null;
  readonly rarityLabel: string | null;
  /** Nom complet lu par les lecteurs d'écran : « Goth Annie », « Annie, Base skin ». */
  readonly name: string;
  /** Nom court des messages (toasts, annonces) : « Goth Annie », « Annie » en best, « Annie (base skin) » ailleurs. */
  readonly short: string;
}

/**
 * Mode `best` : la carte est le champion, le sous-titre est le skin affiché.
 * Modes par skin : la carte est le skin ; une base porte le nom du champion et « Base skin ».
 * Emotes et icônes (T19) : la carte est l'objet, avec sa rareté si elle est connue.
 */
export function cardText(mode: ModeId, card: CardView): CardText {
  if (card.kind !== 'skin') {
    const { name, rarityId, item } = card.item;
    // Objet du jeu (T22) : ses modes actuels, ou son retrait ; dans le nom accessible, après le nom, comme à l'écran.
    if (item) {
      const subtitle = itemModesLabel(item);
      return { title: name, year: null, subtitle, rarity: null, rarityLabel: null, name: `${name}, ${subtitle}`, short: name };
    }
    const label = rarityId ? (RARITY_LABEL.get(rarityId) ?? null) : null;
    return { title: name, year: null, subtitle: label, rarity: rarityId, rarityLabel: label, name, short: name };
  }
  const rarity = card.skin.isBase ? null : card.skin.rarityId;
  const rarityLabel = rarity ? (RARITY_LABEL.get(rarity) ?? null) : null;
  const { name: skinName, year } = splitYear(card.skin.name);
  if (mode === 'best' || card.skin.isBase) {
    const subtitle = card.skin.isBase ? 'Base skin' : card.skin.name;
    const short = mode === 'best' ? card.champion.name : `${card.champion.name} (base skin)`;
    return { title: card.champion.name, year, subtitle: card.skin.isBase ? subtitle : skinName, rarity, rarityLabel, name: `${card.champion.name}, ${subtitle}`, short };
  }
  // Rare et Standard n'ont pas de gemme : le sous-titre textuel est leur seul repère visible.
  return { title: skinName, year, subtitle: rarityLabel, rarity, rarityLabel, name: card.skin.name, short: card.skin.name };
}

/**
 * Badge de gamme (mode `lines` à plusieurs familles, T09 ; maquette : « Star Guardian · PROJECT ») : les familles
 * cochées du skin, dans l'ordre de `families`. `null` si le skin n'en a aucune.
 */
export function familyBadge(skinFamilyIds: readonly string[], families: readonly { readonly id: string; readonly name: string }[]): string | null {
  const hits = families.filter((f) => skinFamilyIds.includes(f.id));
  return hits.length ? hits.map((f) => f.name).join(' · ') : null;
}

/** Initiales de repli quand l'illustration manque : « Twisted Fate » → « TF ». */
export function initials(name: string): string {
  const words = name.split(/[\s'’.-]+/u).filter(Boolean);
  return (words.length > 1 ? (words[0]?.[0] ?? '') + (words[1]?.[0] ?? '') : name.slice(0, 2)).toUpperCase();
}

/**
 * Nom accessible d'une carte : « gamme, nom, rareté, rang et position » ; l'action vient des instructions
 * (aria-describedby). En `best`, la rareté suit le skin choisi.
 */
export function cardLabel(mode: ModeId, view: CardView | UnavailableCard, place: string, badge: string | null = null): string {
  if (!view.available) return `Unavailable entry, ${place}`;
  const t = cardText(mode, view);
  // Réédition : l'année est sur l'illustration ; dans le nom, elle vient après le texte visible (nom, rareté), qui
  // doit y figurer dans le même ordre (WCAG 2.5.3) : « Prestige K/DA Kai'Sa, Mythic, 2022 edition ».
  if (t.year) {
    const named = mode === 'best' ? `${t.title}, ${t.subtitle ?? ''}` : t.title;
    return [badge, named, t.rarityLabel, `${t.year} edition`, place].filter(Boolean).join(', ');
  }
  return [badge, t.name, t.rarityLabel, place].filter(Boolean).join(', ');
}

/** Infobulle d'une carte (maquette : « Ahri — K/DA ALL OUT Ahri »). */
export function cardTitle(mode: ModeId, view: CardView | UnavailableCard): string {
  if (!view.available) return 'Unavailable entry — No longer in the catalog';
  const t = cardText(mode, view);
  // Infobulle : le nom complet, année comprise (« Prestige K/DA Kai'Sa (2022) — Mythic »).
  const withYear = (s: string): string => (t.year ? `${s} (${t.year})` : s);
  if (mode === 'best' && view.kind === 'skin') return t.subtitle ? `${t.title} — ${view.skin.isBase ? t.subtitle : withYear(t.subtitle)}` : t.title;
  return t.subtitle ? `${withYear(t.title)} — ${t.subtitle}` : withYear(t.title);
}

/**
 * Date en clair, à la précision de la source : « Patch 26.23 » pour un skin, le jour pour une base (T19) ; patch
 * d'ajout pour une emote ou une icône, sous le nom que Riot donne au patch (T20).
 */
export const releaseLabel = (release: Release): string =>
  release.kind === 'added'
    ? `Added in ${release.atLatest ? 'or before ' : ''}patch ${riotPatchName(release.patch)}`
    : release.patch
      ? `Patch ${release.patch}`
      : `Released ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(release.date))}`;

/** Modes où l'objet est proposé aujourd'hui (« SR · ARAM · Arena »), sinon « Removed after patch 13.24 » (T22). */
export function itemModesLabel(item: { readonly now: readonly string[]; readonly last: string }): string {
  const now = item.now.filter(isItemMode).map((m) => ITEM_MODE_SHORT[m]);
  return now.length ? now.join(' · ') : `Removed after patch ${riotPatchName(item.last)}`;
}
