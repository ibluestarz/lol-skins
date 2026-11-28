// T05 — Schéma du catalogue statique (docs/catalogue.md).
//
// Partagé par les scripts de synchro/validation (Node) et par l'app (T07, T12) :
// TS pur, sans DOM. Toute évolution passe par docs/catalogue.md et
// CATALOG_SCHEMA_VERSION. v2 (T06) : rareté, familles et couverture des familles.

import { z } from 'zod';

export const CATALOG_SCHEMA_VERSION = 2;

/** Nom affiché d'une base (T01 §2) : Data Dragon la nomme « default ». */
export const BASE_SKIN_NAME = 'Base skin';

/** Data Dragon : `major.minor.patch` (ex. 16.23.1). */
export const DdragonVersionSchema = z.string().regex(/^\d+\.\d+\.\d+$/, 'version Data Dragon attendue (ex. 16.23.1)');
/** CommunityDragon : `major.minor` (ex. 16.23), jamais `latest` (gaps G09). */
export const CdragonPatchSchema = z.string().regex(/^\d+\.\d+$/, 'patch CommunityDragon attendu (ex. 16.23)');
export const LocaleSchema = z.string().regex(/^[a-z]{2}_[A-Z]{2}$/, 'locale attendue (ex. en_US)');
export const ContentHashSchema = z.string().regex(/^sha256-[0-9a-f]{64}$/, 'empreinte attendue : sha256-<64 hex>');

/** Alias Data Dragon (nom de fichier des images), sensible à la casse (gaps G11). */
const AliasSchema = z.string().regex(/^[A-Za-z0-9]+$/, 'alias Data Dragon attendu');
export const NameSchema = z
  .string()
  .min(1)
  .refine((s) => s === s.trim(), 'nom avec des espaces en bord');

export const IMAGE_KINDS = ['loading', 'splash'] as const;
export const ImageKindSchema = z.enum(IMAGE_KINDS);
export type ImageKind = z.infer<typeof ImageKindSchema>;

/**
 * Raretés, de la plus haute à la plus basse (ordre d'affichage et de tri, docs/regles.md §4).
 * Source : CommunityDragon `skins.json` → `rarity`. Jamais devinée (T01 D6).
 */
export const RARITIES = [
  { source: 'kTranscendent', id: 'transcendent', label: 'Transcendent' },
  { source: 'kExalted', id: 'exalted', label: 'Exalted' },
  { source: 'kUltimate', id: 'ultimate', label: 'Ultimate' },
  { source: 'kMythic', id: 'mythic', label: 'Mythic' },
  { source: 'kLegendary', id: 'legendary', label: 'Legendary' },
  { source: 'kEpic', id: 'epic', label: 'Epic' },
  { source: 'kRare', id: 'rare', label: 'Rare' },
  { source: 'kNoRarity', id: 'standard', label: 'Standard' },
] as const;
export const RARITY_IDS = RARITIES.map((r) => r.id);
export const RarityIdSchema = z.enum(RARITY_IDS as [RarityId, ...RarityId[]]);
export type RarityId = (typeof RARITIES)[number]['id'];

/** Une famille est proposée à partir de 6 champions distincts, ou si elle est `pinned` (T06). */
export const FAMILY_THRESHOLD = 6;
/** Identifiant de famille = segment de clé de brouillon (docs/regles.md §5.1). Figé, jamais déduit du nom. */
export const FAMILY_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const FamilyIdSchema = z.string().regex(FAMILY_ID_RE, 'identifiant de famille attendu (ex. star-guardian)');

export const ChampionSchema = z.strictObject({
  /** `key` numérique de Data Dragon (T01 D1). 0 < id < 1000 (T01 §3). */
  id: z.int().min(1).max(999),
  alias: AliasSchema,
  name: NameSchema,
});
export type Champion = z.infer<typeof ChampionSchema>;

export const SkinSchema = z.strictObject({
  /** `skinId` entier (gaps G04 : chaîne dans Data Dragon). ≥ 1000 (T01 §3). */
  id: z.int().min(1000),
  championId: z.int().min(1).max(999),
  /** Numéro Data Dragon, à trous (gaps G03) : seule source des URL d'image. */
  num: z.int().min(0),
  name: NameSchema,
  isBase: z.boolean(),
  /** Rareté (CommunityDragon). `null` pour une base, ou pour une valeur inconnue (rapport de rapprochement). */
  rarityId: RarityIdSchema.nullable(),
  /** Familles du skin, triées par point de code, sans doublon. `[]` pour une base. */
  familyIds: z.array(FamilyIdSchema),
  /** Correctif sourcé de casse par image (scripts/overrides.json, gaps G11). */
  imageAlias: z
    .strictObject({ loading: AliasSchema.optional(), splash: AliasSchema.optional() })
    .optional(),
});
export type Skin = z.infer<typeof SkinSchema>;

export const FamilySchema = z.strictObject({
  id: FamilyIdSchema,
  name: NameSchema,
  /** Skins hors base de la famille, après union de ses lignes (un skin compte une fois). */
  skinCount: z.int().min(0),
  /** Champions distincts de ces skins. */
  championCount: z.int().min(0),
  /** Toujours proposée, même sous le seuil (K/DA). */
  pinned: z.boolean(),
  /** `championCount >= FAMILY_THRESHOLD || pinned` : proposée dans le sélecteur Skin Lines. */
  listed: z.boolean(),
});
export type Family = z.infer<typeof FamilySchema>;

/** `public/catalog/{version}/catalog.json`. `contentHash` couvre tout le reste. */
export const CatalogSchema = z.strictObject({
  schemaVersion: z.literal(CATALOG_SCHEMA_VERSION),
  version: DdragonVersionSchema,
  cdragonPatch: CdragonPatchSchema,
  locale: LocaleSchema,
  contentHash: ContentHashSchema,
  champions: z.array(ChampionSchema).min(1),
  skins: z.array(SkinSchema).min(1),
  /** Toutes les familles connues, proposées ou non (T01 D10), triées par `id` (point de code). */
  families: z.array(FamilySchema),
});
export type Catalog = z.infer<typeof CatalogSchema>;

export const CATALOG_PATH_RE = /^\/catalog\/\d+\.\d+\.\d+\/catalog\.json$/;
/** Copie canonique, par version (revalidée : enrichissable sans changer de version, T05). */
export const catalogPath = (version: string): string => `/catalog/${version}/catalog.json`;
/**
 * Copie à empreinte servie à l'application (T12) : son nom dérive du contenu (`contentHash`), elle ne change
 * jamais, donc elle est mise en cache `immutable`. Seul `current.json` (quelques centaines d'octets) est revalidé.
 */
export const catalogFilePath = (contentHash: string): string => `/catalog-files/${contentHash.slice('sha256-'.length, 'sha256-'.length + 16)}.json`;
export const CATALOG_FILE_RE = /^\/catalog-files\/[0-9a-f]{16}\.json$/;

/** `public/catalog/current.json` : le seul fichier non versionné. */
export const ManifestSchema = z.strictObject({
  schemaVersion: z.literal(CATALOG_SCHEMA_VERSION),
  version: DdragonVersionSchema,
  cdragonPatch: CdragonPatchSchema,
  locale: LocaleSchema,
  syncedAt: z.iso.datetime(),
  contentHash: ContentHashSchema,
  /** Copie à empreinte que charge l'application (`catalogFilePath(contentHash)`, T12). */
  path: z.string().regex(CATALOG_FILE_RE),
  totals: z.strictObject({
    champions: z.int().min(1),
    skins: z.int().min(1),
    bases: z.int().min(1),
    /** Gammes proposées dans le sélecteur (`listed`) : l'accueil et le pied de page les affichent sans charger le catalogue (T12). */
    lines: z.int().min(0),
  }),
  /** Fraîcheur et couverture des familles (T06 étape 5). */
  familiesCoverage: z.strictObject({
    /** Date de validation de scripts/family-map.json. */
    mapValidatedAt: z.iso.date(),
    /** Patch CommunityDragon sur lequel la table a été validée. */
    mapPatch: CdragonPatchSchema,
    /** `false` si skinlines.json était indisponible : noms repris de la table, non revérifiés. */
    namesVerified: z.boolean(),
    nonBaseSkins: z.int().min(0),
    /** Skins hors base dont toutes les lignes sont connues de la table. */
    mappedSkins: z.int().min(0),
    /** mappedSkins / nonBaseSkins, arrondi à 4 décimales. */
    coverage: z.number().min(0).max(1),
    /** Lignes CommunityDragon absentes de la table (rapport de rapprochement). */
    unknownLines: z.array(z.int().min(0)),
  }),
  /** Catalogue publié avant celui-ci (retour arrière T14), `null` au premier. */
  previous: z.strictObject({ version: DdragonVersionSchema, contentHash: ContentHashSchema }).nullable(),
});
export type Manifest = z.infer<typeof ManifestSchema>;

/** `scripts/overrides.json` : correctifs sourcés, jamais déduits. */
export const OverridesSchema = z.strictObject({
  $comment: z.string().optional(),
  imageAlias: z.array(
    z.strictObject({
      skinId: z.int().min(1000),
      kind: ImageKindSchema,
      alias: AliasSchema,
      /** Où l'écart est prouvé (ex. reports/gaps.md#g11). */
      source: z.string().min(1),
    }),
  ),
});
export type Overrides = z.infer<typeof OverridesSchema>;
