// Export d'une tier list en image : ce qui est dessiné, calculé depuis le brouillon (pur, sans DOM).
// Titre = nom du mode en capitales (« SKIN LINES »), sous-titre = éléments du périmètre (« Star Guardian · PROJECT »),
// rangs dans l'ordre avec les cartes telles que l'éditeur les montre (skin choisi en Best), pied : mention Legal
// Jibber Jabber (docs/policy.md §3.2, Q5) et adresse du site. La réserve (« Unranked ») n'est pas exportée.
import { imageUrl } from '../catalog/images.ts';
import { type CardKey, type Catalog, defaultTitle, type Draft, MODE_TITLES, resolveCard } from '../domain/index.ts';
import { cardText, initials } from '../editor/cardText.ts';
import { scopeChips } from '../editor/scopeLabels.ts';
import { LEGAL_JIBBER_JABBER_NOTICE } from '../legal.ts';

export interface ExportCard {
  readonly key: CardKey;
  readonly title: string;
  readonly subtitle: string | null;
  /** Portrait Data Dragon (`loading`), `null` pour une entrée indisponible. */
  readonly image: string | null;
  readonly initials: string;
}

export interface ExportTier {
  readonly label: string;
  readonly color: string;
  readonly cards: readonly ExportCard[];
}

export interface ExportModel {
  /** Nom du mode en capitales : « SKIN LINES ». */
  readonly heading: string;
  /** Éléments du périmètre séparés par « · », `null` pour Full et Best. */
  readonly subheading: string | null;
  readonly tiers: readonly ExportTier[];
  readonly ranked: number;
  readonly notice: string;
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
  const champions = new Map(catalog.champions.map((c) => [c.id, c]));
  const tiers = draft.tiers.map((t): ExportTier => ({
    label: t.label,
    color: t.color,
    cards: t.items.map((key): ExportCard => {
      const view = resolveCard(catalog, draft, key);
      if (!view.available) return { key, title: 'Unavailable entry', subtitle: null, image: null, initials: '?' };
      const text = cardText(draft.mode, view);
      const champion = champions.get(view.champion.id) ?? view.champion;
      return { key, title: text.title, subtitle: text.subtitle, image: imageUrl(champion, view.skin, 'loading'), initials: initials(text.title) };
    }),
  }));
  const chips = scopeChips(catalog, draft);
  const name = draft.title.trim() || defaultTitle(catalog, draft);
  return {
    heading: MODE_TITLES[draft.mode].toUpperCase(),
    subheading: chips.length ? chips.map((c) => c.label).join(' · ') : null,
    tiers,
    ranked: tiers.reduce((n, t) => n + t.cards.length, 0),
    notice: LEGAL_JIBBER_JABBER_NOTICE,
    site: site.replace(/^https?:\/\//, '').replace(/\/+$/, ''),
    fileStem: `league-of-skins-${slug(name) || draft.mode}`,
  };
}
