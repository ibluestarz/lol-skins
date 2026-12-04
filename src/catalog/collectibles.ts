// T19 — Emotes, icônes d'invocateur et dates de sortie (docs/catalogue.md §10) : fichiers à part du catalogue
// des skins, chargés seulement par les modes qui s'en servent. TS pur, partagé par les scripts et l'application.

import { z } from 'zod';
import { CdragonPatchSchema, ContentHashSchema, NameSchema, RarityIdSchema } from './schema.ts';

export const COLLECTIBLES_SCHEMA_VERSION = 1;

/** Type d'objet, toujours explicite : une emote et une icône peuvent porter le même ID numérique. */
export const COLLECTIBLE_TYPES = ['emote', 'icon', 'item'] as const;
export type CollectibleType = (typeof COLLECTIBLE_TYPES)[number];

/**
 * Patch (nom des données, « 16.23 ») où l'objet est apparu dans les fichiers du jeu : un ajout, pas une sortie (T20).
 * `atLatest` : le patch précédent n'a pas d'archive, l'ajout peut être plus ancien.
 */
export const AddedSchema = z.object({ patch: CdragonPatchSchema, atLatest: z.literal(true).optional() });
export type Added = z.infer<typeof AddedSchema>;

/**
 * Objet du jeu (T22, docs/catalogue.md §11) : une carte par nom, tous ses IDs confondus (Infinity Edge en a cinq).
 * `modes` : dernier patch où un de ses IDs était proposé dans chaque mode ; `now` : modes où il l'est au patch du fichier.
 */
// Clés de mode lues comme du texte : une page ouverte ignore un mode ajouté après elle (`isItemMode`) ; les scripts
// refusent une clé inconnue (`validateCollectibles`).
export const ItemInfoSchema = z.object({
  modes: z.record(z.string().min(1), CdragonPatchSchema),
  now: z.array(z.string().min(1)),
  /** Dernier patch où l'objet était proposé dans un mode ; sans mode connu, dernier patch où il figurait dans les fichiers. */
  last: CdragonPatchSchema,
});
export type ItemInfo = z.infer<typeof ItemInfoSchema>;

// Objets lus sans refuser les champs inconnus : une page restée ouverte doit pouvoir lire les données d'une version
// plus récente du site. Les scripts, eux, les refusent (`readPublishedCollectibles`).
export const CollectibleSchema = z.object({
  type: z.enum(COLLECTIBLE_TYPES),
  /** ID de la source, stable ; 0 est un ID valide (icône « Blue Minion Bruiser »). Unique par type seulement. */
  id: z.int().min(0),
  name: NameSchema,
  /**
   * Chemin CommunityDragon sous `global/default/`, en minuscules ; objets : chemin Data Dragon sous `cdn/`
   * (« 16.23.1/img/item/3031.png »), dernière version qui contenait l'objet. `null` si la source n'en donne pas.
   */
  image: z.string().regex(/^[a-z0-9][^?#\\]*\.(?:png|jpg)$/).nullable(),
  /** `null` : rareté inconnue de la source. */
  rarityId: RarityIdSchema.nullable(),
  /** Équipe esport identifiée (docs/catalogue.md §10), `null` sinon. */
  team: z.string().min(1).nullable(),
  /** Absent : patch d'ajout inconnu. */
  added: AddedSchema.optional(),
  /** Objets seulement. */
  item: ItemInfoSchema.optional(),
});
export type Collectible = z.infer<typeof CollectibleSchema>;

export const CollectiblesFileSchema = z.object({
  schemaVersion: z.literal(COLLECTIBLES_SCHEMA_VERSION),
  cdragonPatch: CdragonPatchSchema,
  type: z.enum(COLLECTIBLE_TYPES),
  items: z.array(CollectibleSchema).min(1),
});
export type CollectiblesFile = z.infer<typeof CollectiblesFileSchema>;

/** Patch tel que Riot le nomme dans ses notes (« 26.23 »), et jour de publication des notes (sert au tri). */
export const PatchReleaseSchema = z.object({
  patch: z.string().regex(/^\d+\.(?:S\d\.)?\d+$/),
  date: z.iso.date(),
  skins: z.array(z.int().min(1000)),
});

export const ReleasesFileSchema = z.object({
  schemaVersion: z.literal(COLLECTIBLES_SCHEMA_VERSION),
  /** Sortie des skins, au patch près (notes de patch officielles). */
  patches: z.array(PatchReleaseSchema),
  /** Date de sortie des champions (Riot Universe), par `championId` : celle de leur skin de base. */
  champions: z.record(z.string().regex(/^[1-9]\d*$/), z.iso.date()),
});
export type ReleasesFile = z.infer<typeof ReleasesFileSchema>;

export const COLLECTIBLES_FILE_RE = /^\/collectibles-files\/[0-9a-f]{16}\.json$/;
export const collectiblesFilePath = (hash: string): string => `/collectibles-files/${hash.slice('sha256-'.length, 'sha256-'.length + 16)}.json`;

const FileRefSchema = z.object({
  path: z.string().regex(COLLECTIBLES_FILE_RE),
  contentHash: ContentHashSchema,
});
const TypeRefSchema = FileRefSchema.extend({
  total: z.int().min(1),
  withRarity: z.int().min(0),
  withTeam: z.int().min(0),
  withAdded: z.int().min(0).optional(),
});

/** `public/collectibles/current.json` : seul fichier revalidé ; il désigne les copies à empreinte. */
export const CollectiblesManifestSchema = z.object({
  schemaVersion: z.literal(COLLECTIBLES_SCHEMA_VERSION),
  cdragonPatch: CdragonPatchSchema,
  emote: TypeRefSchema,
  icon: TypeRefSchema,
  /** Absent des manifestes d'avant T22. */
  item: TypeRefSchema.optional(),
  releases: FileRefSchema.extend({ skins: z.int().min(0), champions: z.int().min(0) }),
});
export type CollectiblesManifest = z.infer<typeof CollectiblesManifestSchema>;
