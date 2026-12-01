// T19 — Emotes, icônes d'invocateur et dates de sortie (docs/catalogue.md §10) : fichiers à part du catalogue
// des skins, chargés seulement par les modes qui s'en servent. TS pur, partagé par les scripts et l'application.

import { z } from 'zod';
import { CdragonPatchSchema, ContentHashSchema, NameSchema, RarityIdSchema } from './schema.ts';

export const COLLECTIBLES_SCHEMA_VERSION = 1;

/** Type d'objet, toujours explicite : une emote et une icône peuvent porter le même ID numérique. */
export const COLLECTIBLE_TYPES = ['emote', 'icon'] as const;
export type CollectibleType = (typeof COLLECTIBLE_TYPES)[number];

export const CollectibleSchema = z.strictObject({
  type: z.enum(COLLECTIBLE_TYPES),
  /** ID de la source, stable ; 0 est un ID valide (icône « Blue Minion Bruiser »). Unique par type seulement. */
  id: z.int().min(0),
  name: NameSchema,
  /** Chemin CommunityDragon sous `global/default/`, en minuscules ; `null` si la source n'en donne pas. */
  image: z.string().regex(/^[a-z0-9][^?#\\]*\.(?:png|jpg)$/).nullable(),
  /** `null` : rareté inconnue de la source. */
  rarityId: RarityIdSchema.nullable(),
  /** Équipe esport identifiée (docs/catalogue.md §10), `null` sinon. */
  team: z.string().min(1).nullable(),
});
export type Collectible = z.infer<typeof CollectibleSchema>;

export const CollectiblesFileSchema = z.strictObject({
  schemaVersion: z.literal(COLLECTIBLES_SCHEMA_VERSION),
  cdragonPatch: CdragonPatchSchema,
  type: z.enum(COLLECTIBLE_TYPES),
  items: z.array(CollectibleSchema).min(1),
});
export type CollectiblesFile = z.infer<typeof CollectiblesFileSchema>;

/** Patch tel que Riot le nomme dans ses notes (« 26.23 »), et jour de publication des notes (sert au tri). */
export const PatchReleaseSchema = z.strictObject({
  patch: z.string().regex(/^\d+\.(?:S\d\.)?\d+$/),
  date: z.iso.date(),
  skins: z.array(z.int().min(1000)),
});

export const ReleasesFileSchema = z.strictObject({
  schemaVersion: z.literal(COLLECTIBLES_SCHEMA_VERSION),
  /** Sortie des skins, au patch près (notes de patch officielles). */
  patches: z.array(PatchReleaseSchema),
  /** Date de sortie des champions (Riot Universe), par `championId` : celle de leur skin de base. */
  champions: z.record(z.string().regex(/^[1-9]\d*$/), z.iso.date()),
});
export type ReleasesFile = z.infer<typeof ReleasesFileSchema>;

export const COLLECTIBLES_FILE_RE = /^\/collectibles-files\/[0-9a-f]{16}\.json$/;
export const collectiblesFilePath = (hash: string): string => `/collectibles-files/${hash.slice('sha256-'.length, 'sha256-'.length + 16)}.json`;

const FileRefSchema = z.strictObject({
  path: z.string().regex(COLLECTIBLES_FILE_RE),
  contentHash: ContentHashSchema,
});
const TypeRefSchema = FileRefSchema.extend({
  total: z.int().min(1),
  withRarity: z.int().min(0),
  withTeam: z.int().min(0),
});

/** `public/collectibles/current.json` : seul fichier revalidé ; il désigne les copies à empreinte. */
export const CollectiblesManifestSchema = z.strictObject({
  schemaVersion: z.literal(COLLECTIBLES_SCHEMA_VERSION),
  cdragonPatch: CdragonPatchSchema,
  emote: TypeRefSchema,
  icon: TypeRefSchema,
  releases: FileRefSchema.extend({ skins: z.int().min(0), champions: z.int().min(0) }),
});
export type CollectiblesManifest = z.infer<typeof CollectiblesManifestSchema>;
