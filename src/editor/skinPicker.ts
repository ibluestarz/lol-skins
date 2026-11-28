// T10 — Modèle du sélecteur de skin (mode `best`) : options dans l'ordre du ticket et textes.
// TS pur (vérifié aussi par tsconfig.node.json, mesuré par la couverture).

import { RARITIES } from '../catalog/schema.ts';
import { type Catalog, type ChampionId, type Draft, indexCatalog, type RarityId, type Skin, type SkinId } from '../domain/index.ts';

const RARITY_LABEL = new Map<RarityId, string>(RARITIES.map((r) => [r.id, r.label]));

export interface SkinOption {
  readonly skin: Skin;
  /** Nom affiché : « Swain — Base skin » pour la base, sinon le nom complet du skin. */
  readonly label: string;
  /** `null` pour la base (masque) et pour une rareté inconnue. */
  readonly rarity: RarityId | null;
  /** « Base skin » pour la base, sinon le libellé de rareté (Rare et Standard compris). */
  readonly rarityLabel: string | null;
  /** Gammes proposées du skin (prototype : `listed`, hors Legacy), dans l'ordre du catalogue. */
  readonly families: readonly string[];
}

/** Options d'un champion : la base en premier, puis les skins dans l'ordre de `num` (étape 2). */
export function pickerOptions(catalog: Catalog, championId: ChampionId): readonly SkinOption[] {
  const index = indexCatalog(catalog);
  const champion = index.champions.get(championId);
  const skins = index.skinsOf.get(championId);
  if (!champion || !skins) return [];
  // `skinsOf` est déjà trié par `num` ; la base passe devant quoi qu'il arrive.
  const ordered = [...skins.filter((s) => s.isBase), ...skins.filter((s) => !s.isBase)];
  return ordered.map((skin) => {
    const rarity = skin.isBase ? null : skin.rarityId;
    return {
      skin,
      label: skin.isBase ? `${champion.name} — Base skin` : skin.name,
      rarity,
      rarityLabel: skin.isBase ? 'Base skin' : rarity ? (RARITY_LABEL.get(rarity) ?? null) : null,
      families: skin.familyIds
        .map((id) => index.families.get(id))
        .filter((f) => f !== undefined && f.listed && f.id !== 'legacy')
        .map((f) => f?.name ?? ''),
    };
  });
}

/** Skin affiché aujourd'hui : le choix s'il est valide, sinon la base (même règle que `resolveCard`). */
export function currentSkinId(catalog: Catalog, draft: Draft, championId: ChampionId): SkinId | null {
  const index = indexCatalog(catalog);
  const pick = draft.choice[championId];
  const chosen = pick === undefined ? undefined : index.skins.get(pick);
  if (chosen?.championId === championId && !chosen.isBase) return chosen.id;
  return index.baseOf.get(championId)?.id ?? null;
}

/** Toast après un choix (maquette : « Swain now shows Crystal Rose Swain. Position unchanged: S, 1 of 2. »). */
export function choiceMessage(championName: string, skin: Pick<Skin, 'isBase' | 'name'>, position: string): string {
  return `${championName} now shows ${skin.isBase ? 'Base skin' : skin.name}. Position unchanged: ${position}.`;
}
