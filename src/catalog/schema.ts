// T05 — Schéma du catalogue statique (docs/catalogue.md).
//
// Partagé par les scripts de synchro/validation (Node) et par l'app (T07, T12) :
// TS pur, sans DOM. Toute évolution passe par docs/catalogue.md et
// CATALOG_SCHEMA_VERSION. T06 étend `SkinSchema` (rarityId, familyIds).

import { z } from 'zod';

export const CATALOG_SCHEMA_VERSION = 1;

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
const NameSchema = z
  .string()
  .min(1)
  .refine((s) => s === s.trim(), 'nom avec des espaces en bord');

export const IMAGE_KINDS = ['loading', 'splash'] as const;
export const ImageKindSchema = z.enum(IMAGE_KINDS);
export type ImageKind = z.infer<typeof ImageKindSchema>;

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
  /** Correctif sourcé de casse par image (scripts/overrides.json, gaps G11). */
  imageAlias: z
    .strictObject({ loading: AliasSchema.optional(), splash: AliasSchema.optional() })
    .optional(),
});
export type Skin = z.infer<typeof SkinSchema>;

/** `public/catalog/{version}/catalog.json`. `contentHash` couvre tout le reste. */
export const CatalogSchema = z.strictObject({
  schemaVersion: z.literal(CATALOG_SCHEMA_VERSION),
  version: DdragonVersionSchema,
  cdragonPatch: CdragonPatchSchema,
  locale: LocaleSchema,
  contentHash: ContentHashSchema,
  champions: z.array(ChampionSchema).min(1),
  skins: z.array(SkinSchema).min(1),
});
export type Catalog = z.infer<typeof CatalogSchema>;

export const CATALOG_PATH_RE = /^\/catalog\/\d+\.\d+\.\d+\/catalog\.json$/;
export const catalogPath = (version: string): string => `/catalog/${version}/catalog.json`;

/** `public/catalog/current.json` : le seul fichier non versionné. */
export const ManifestSchema = z.strictObject({
  schemaVersion: z.literal(CATALOG_SCHEMA_VERSION),
  version: DdragonVersionSchema,
  cdragonPatch: CdragonPatchSchema,
  locale: LocaleSchema,
  syncedAt: z.iso.datetime(),
  contentHash: ContentHashSchema,
  path: z.string().regex(CATALOG_PATH_RE),
  totals: z.strictObject({
    champions: z.int().min(1),
    skins: z.int().min(1),
    bases: z.int().min(1),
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
