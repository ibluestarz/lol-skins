// Export d'une tier list en image : ce qui est dessiné, calculé depuis le brouillon (pur, sans DOM).
// Titre = nom du mode en capitales (« SKIN LINES »), sous-titre = éléments du périmètre (« Star Guardian · PROJECT »),
// rangs dans l'ordre avec les cartes telles que l'éditeur les montre (skin choisi en Best), pied : adresse du site.
// La réserve (« Unranked ») n'est pas exportée. Pas de mention Riot sur l'image : décision du porteur du projet
// (29/11/2026) tant que le site n'est pas diffusé, à revoir avec la réponse de Riot (docs/policy.md Q5).
import { type CardKey, type Catalog, defaultTitle, type Draft, MODE_TITLES, resolveCard } from '../domain/index.ts';
import { cardImage } from '../editor/cardImage.ts';
import { cardText, initials } from '../editor/cardText.ts';
import { scopeChips } from '../editor/scopeLabels.ts';

export interface ExportCard {
  readonly key: CardKey;
  readonly title: string;
  readonly subtitle: string | null;
  /** Année d'une réédition (« 2022 »), en pastille sur l'illustration ; `null` sinon. */
  readonly year: string | null;
  /** Portrait Data Dragon (`loading`), emote ou icône ; `null` sans illustration ou pour une entrée indisponible. */
  readonly image: string | null;
  /** Emote ou icône : dessinée entière, jamais recadrée. */
  readonly contain: boolean;
  readonly initials: string;
}

export interface ExportTier {
  readonly label: string;
  readonly color: string;
  readonly cards: readonly ExportCard[];
}

export interface ExportModel {
  /**
   * Titre : celui que le joueur a donné à sa tier list s'il l'a modifié (tel quel), sinon le nom du mode en
   * capitales (« SKIN LINES »). Demande du 29/11.
   */
  readonly heading: string;
  /**
   * Sous-titre : éléments du périmètre séparés par « · » (`null` pour Full et Best) ; avec un titre modifié, le nom
   * du mode passe en tête (« Skin Lines · PROJECT · Star Guardian »).
   */
  readonly subheading: string | null;
  /** `true` si le titre de la tier list a été modifié par le joueur. */
  readonly customTitle: boolean;
  readonly tiers: readonly ExportTier[];
  readonly ranked: number;
  /** Adresse du site, sans protocole : « lol-skins.bluestarz.workers.dev ». */
  readonly site: string;
  /** Nom de fichier sans extension : « league-of-skins-star-guardian-project ». */
  readonly fileStem: string;
}

const slug = (s: string): string =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

export function exportModel(catalog: Catalog, draft: Draft, site: string): ExportModel {
  const tiers = draft.tiers.map((t): ExportTier => ({
    label: t.label,
    color: t.color,
    cards: t.items.map((key): ExportCard => {
      const view = resolveCard(catalog, draft, key);
      if (!view.available) return { key, title: 'Unavailable entry', subtitle: null, year: null, image: null, contain: false, initials: '?' };
      const text = cardText(draft.mode, view);
      const image = cardImage(view);
      return { key, title: text.title, subtitle: text.subtitle, year: text.year, image: image.src, contain: image.square, initials: initials(text.title) };
    }),
  }));
  const chips = scopeChips(catalog, draft).map((c) => c.label);
  const fallback = defaultTitle(catalog, draft);
  const typed = draft.title.trim();
  const custom = typed !== '' && typed !== fallback;
  const name = typed || fallback;
  return {
    heading: custom ? typed : MODE_TITLES[draft.mode].toUpperCase(),
    subheading: custom ? [MODE_TITLES[draft.mode], ...chips].join(' · ') : chips.length ? chips.join(' · ') : null,
    customTitle: custom,
    tiers,
    ranked: tiers.reduce((n, t) => n + t.cards.length, 0),
    site: site.replace(/^https?:\/\//, '').replace(/\/+$/, ''),
    fileStem: `league-of-skins-${slug(name) || draft.mode}`,
  };
}
