// T19 — Synchronisation des emotes, des icônes et des dates de sortie (docs/catalogue.md §10) :
// public/collectibles/current.json + public/collectibles-files/<empreinte>.json.
//
// Séparée du catalogue des skins : une source en panne ou suspecte garde la dernière version publiée de sa partie,
// et ne bloque jamais la publication des skins. Une métadonnée absente n'écarte jamais un objet.

import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import {
  type Collectible,
  COLLECTIBLES_SCHEMA_VERSION,
  type CollectiblesFile,
  CollectiblesFileSchema,
  collectiblesFilePath,
  type CollectiblesManifest,
  CollectiblesManifestSchema,
  type CollectibleType,
  ReleasesFileSchema,
  type ReleasesFile,
} from '../../src/catalog/collectibles.ts';
import { collectibleImageUrl } from '../../src/catalog/images.ts';
import type { Catalog, RarityId } from '../../src/catalog/schema.ts';
import { sha256 } from './canonical-json.ts';
import { type FetchLike, getJson, getText, headStatus, HttpError, type NetOptions, pool } from './net.ts';
import { readTextOrNull } from './published.ts';
import { buildReleases, parsePatchNotes, patchNoteOf, SKIN_RELEASES_PATH, SkinReleasesSchema, UNIVERSE_URL } from './releases.ts';

export const COLLECTIBLES_CURRENT = 'public/collectibles/current.json';
export const COLLECTIBLES_DIR = 'public/collectibles-files';
export const TEAMS_PATH = 'data/esports-teams.json';
/** Une source qui perd plus de 5 % de ses objets est suspecte : sa partie n'est pas publiée. */
export const MAX_DROP = 0.05;

export const TeamsSchema = z.strictObject({
  $comment: z.string(),
  reviewedAt: z.iso.date(),
  cdragonPatch: z.string(),
  notTeams: z.array(z.string()),
  emotes: z.array(z.strictObject({ id: z.int().min(0), name: z.string(), team: z.string().min(1), source: z.string().min(1) })),
});
export type Teams = z.infer<typeof TeamsSchema>;

/**
 * Rareté d'une icône, code « riot » de CommunityDragon : table du client officiel
 * (`rcp-fe-common-libs`, `summonerIconRarityInformationByTier`, 16.23). Emotes : la source n'a aucune rareté.
 */
export const ICON_RARITY: Readonly<Record<number, RarityId>> = {
  0: 'standard', 1: 'rare', 2: 'epic', 3: 'legendary', 4: 'mythic', 5: 'ultimate', 6: 'exalted', 7: 'transcendent',
};

/** Icône de remplacement du client, listée par Data Dragon mais jamais distribuée. */
const PLACEHOLDER_ICONS: ReadonlySet<number> = new Set([501]);

const IconsSchema = z.array(z.looseObject({
  id: z.int().min(0),
  title: z.string(),
  imagePath: z.string().optional(),
  rarities: z.array(z.looseObject({ region: z.string(), rarity: z.int() })),
  esportsTeam: z.string().optional(),
})).min(1);
const EmotesSchema = z.array(z.looseObject({ id: z.int().min(0), name: z.string(), inventoryIcon: z.string() })).min(1);
const DdIconsSchema = z.looseObject({ data: z.record(z.string().regex(/^\d+$/), z.unknown()) });

const imageOf = (raw: string | undefined): string | null => {
  const path = (raw ?? '').replace(/^\/lol-game-data\/assets\//i, '').toLowerCase();
  return /^[a-z0-9][^?#\\]*\.(?:png|jpg)$/.test(path) ? path : null;
};
const byId = (a: Collectible, b: Collectible): number => a.id - b.id;

/**
 * Icônes live : présentes dans Data Dragon (`profileicon.json`, liste officielle de la version live) et nommées par
 * CommunityDragon. Une icône sans rareté « riot » reste classable (`rarityId: null`).
 */
export function buildIcons(icons: unknown, ddIcons: unknown, teams: Teams): Collectible[] {
  const live = new Set(Object.keys(DdIconsSchema.parse(ddIcons).data).map(Number));
  const notTeams = new Set(teams.notTeams);
  return IconsSchema.parse(icons)
    .filter((i) => live.has(i.id) && !PLACEHOLDER_ICONS.has(i.id) && i.title.trim())
    .map((i): Collectible => {
      const code = i.rarities.find((r) => r.region === 'riot')?.rarity;
      const team = i.esportsTeam?.trim() ?? '';
      return {
        type: 'icon',
        id: i.id,
        name: i.title.replace(/\s+/g, ' ').trim(),
        image: imageOf(i.imagePath),
        rarityId: code === undefined ? null : (ICON_RARITY[code] ?? null),
        team: team && !notTeams.has(team) ? team : null,
      };
    })
    .sort(byId);
}

/**
 * Emotes du patch live, moins les gabarits sans nom et les entrées que Riot marque lui-même « DO NOT TRANSLATE ».
 * Les emotes gagnées dans TFT en font partie : l'inventaire est commun, elles s'équipent dans League of Legends.
 * Équipe : table par ID (data/esports-teams.json), jamais une recherche de mots dans le nom.
 */
export function buildEmotes(emotes: unknown, teams: Teams): Collectible[] {
  const teamOf = new Map(teams.emotes.map((t) => [t.id, t.team]));
  return EmotesSchema.parse(emotes)
    .filter((e) => e.name.trim() && !e.name.includes('DO NOT TRANSLATE') && !/\/SummonerEmotes\/Templates\//i.test(e.inventoryIcon))
    .map((e): Collectible => ({
      type: 'emote',
      id: e.id,
      name: e.name.replace(/\s+/g, ' ').trim(),
      image: imageOf(e.inventoryIcon),
      rarityId: null,
      team: teamOf.get(e.id) ?? null,
    }))
    .sort(byId);
}

export interface CollectiblesOptions {
  root: string;
  fetch: FetchLike;
  catalog: Catalog;
  net?: Partial<Omit<NetOptions, 'fetch'>>;
  log?: (line: string) => void;
}
export interface CollectiblesResult {
  readonly status: 'published' | 'unchanged' | 'failed';
  readonly manifest: CollectiblesManifest | null;
  /** Anomalies (source en panne, part gardée, image manquante) : signalées, jamais bloquantes pour les skins. */
  readonly warnings: readonly string[];
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function writeAtomic(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  await writeFile(tmp, text);
  await rename(tmp, path);
}

/** Un objet par ligne : des diffs git lisibles. */
const formatItems = (file: CollectiblesFile): string => {
  const { items, ...head } = file;
  return `${JSON.stringify(head).slice(0, -1)},"items":[\n${items.map((i) => JSON.stringify(i)).join(',\n')}\n]}\n`;
};

async function readPublishedCollectibles(root: string): Promise<{ manifest: CollectiblesManifest; emote: CollectiblesFile; icon: CollectiblesFile; releases: ReleasesFile } | null> {
  const text = await readTextOrNull(join(root, COLLECTIBLES_CURRENT));
  if (text === null) return null;
  const manifest = CollectiblesManifestSchema.parse(JSON.parse(text));
  const load = async (ref: { path: string; contentHash: string }): Promise<unknown> => {
    const body = await readFile(join(root, 'public', ref.path), 'utf8');
    if (sha256(body) !== ref.contentHash) throw new Error(`${ref.path} : empreinte différente du manifeste`);
    return JSON.parse(body) as unknown;
  };
  return {
    manifest,
    emote: CollectiblesFileSchema.parse(await load(manifest.emote)),
    icon: CollectiblesFileSchema.parse(await load(manifest.icon)),
    releases: ReleasesFileSchema.parse(await load(manifest.releases)),
  };
}

/** `pnpm catalog:validate` : schémas, empreintes, IDs uniques par type et triés, totaux. */
export async function validateCollectibles(root: string): Promise<{ manifest: CollectiblesManifest | null; errors: string[] }> {
  try {
    const p = await readPublishedCollectibles(root);
    if (!p) return { manifest: null, errors: [`${COLLECTIBLES_CURRENT} absent`] };
    const errors: string[] = [];
    for (const type of ['emote', 'icon'] as const) {
      const items = p[type].items;
      const ref = p.manifest[type];
      if (p[type].type !== type || items.some((i) => i.type !== type)) errors.push(`${type} : type d’objet inattendu`);
      if (items.some((i, k) => k > 0 && i.id <= (items[k - 1] as Collectible).id)) errors.push(`${type} : IDs en double ou non triés`);
      if (ref.total !== items.length || ref.withRarity !== items.filter((i) => i.rarityId).length || ref.withTeam !== items.filter((i) => i.team).length) errors.push(`${type} : totaux du manifeste différents du fichier`);
    }
    return { manifest: p.manifest, errors };
  } catch (e) {
    return { manifest: null, errors: [`emotes et icônes : ${message(e)}`] };
  }
}

/** Relève la note du patch courant si elle ne l'est pas déjà. Les notes déjà relevées ne sont jamais retéléchargées. */
async function updateSkinReleases(opts: CollectiblesOptions, net: NetOptions, warnings: string[]) {
  const path = join(opts.root, SKIN_RELEASES_PATH);
  const notes = SkinReleasesSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  const { patch, urls } = patchNoteOf(opts.catalog.cdragonPatch);
  if (notes.patches.some((p) => p.patch === patch)) return notes;
  for (const url of urls) {
    try {
      const parsed = parsePatchNotes(await getText(url, net));
      if (!parsed) {
        warnings.push(`notes ${patch} : aucune liste de skins reconnue (${url})`);
        return notes;
      }
      const next = { ...notes, patches: [...notes.patches, { patch, date: parsed.date, url, names: parsed.names }] };
      await writeAtomic(path, formatSkinReleases(next));
      return next;
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) continue;
      warnings.push(`notes ${patch} illisibles : ${message(e)}`);
      return notes;
    }
  }
  warnings.push(`notes ${patch} introuvables : les skins du patch restent sans date`);
  return notes;
}

export const formatSkinReleases = (notes: z.infer<typeof SkinReleasesSchema>): string =>
  `{\n  "$comment": ${JSON.stringify(notes.$comment)},\n  "patches": [\n${notes.patches.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]\n}\n`;

export async function syncCollectibles(opts: CollectiblesOptions): Promise<CollectiblesResult> {
  const net: NetOptions = { ...opts.net, fetch: opts.fetch };
  const log = opts.log ?? (() => undefined);
  const warnings: string[] = [];
  const { version, cdragonPatch } = opts.catalog;
  try {
    const teams = TeamsSchema.parse(JSON.parse(await readFile(join(opts.root, TEAMS_PATH), 'utf8')));
    const previous = await readPublishedCollectibles(opts.root).catch((e: unknown) => {
      warnings.push(`emotes et icônes publiées illisibles, reconstruites : ${message(e)}`);
      return null;
    });
    const base = `https://raw.communitydragon.org/${cdragonPatch}/plugins/rcp-be-lol-game-data/global/default/v1`;

    const part = async (type: CollectibleType, build: () => Promise<Collectible[]>): Promise<CollectiblesFile> => {
      const prev = previous?.[type];
      try {
        const items = await build();
        if (prev && items.length < prev.items.length * (1 - MAX_DROP)) throw new Error(`${prev.items.length} → ${items.length} objets`);
        return CollectiblesFileSchema.parse({ schemaVersion: COLLECTIBLES_SCHEMA_VERSION, cdragonPatch, type, items });
      } catch (e) {
        if (!prev) throw e;
        warnings.push(`${type} : version publiée gardée (${message(e)})`);
        return prev;
      }
    };
    const [emote, icon, universe] = await Promise.all([
      part('emote', async () => buildEmotes(await getJson(`${base}/summoner-emotes.json`, net), teams)),
      part('icon', async () => {
        const [icons, dd] = await Promise.all([
          getJson(`${base}/summoner-icons.json`, net),
          getJson(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/profileicon.json`, net),
        ]);
        return buildIcons(icons, dd, teams);
      }),
      getJson(UNIVERSE_URL, net).catch((e: unknown) => {
        warnings.push(`Riot Universe indisponible, dates des champions gardées : ${message(e)}`);
        return null;
      }),
    ]);
    const notes = await updateSkinReleases(opts, net, warnings);
    const releases = buildReleases(opts.catalog, notes, universe, previous?.releases ?? null);
    if (releases.conflicting.length) warnings.push(`skins annoncés par deux notes, laissés sans date : ${releases.conflicting.join(', ')}`);

    // Illustrations des nouveaux objets : signalées si elles manquent. La carte affiche alors son nom et reste classable.
    for (const file of [emote, icon]) {
      const before = new Map(previous?.[file.type].items.map((i) => [i.id, i.image]));
      const fresh = file.items.filter((i) => i.image !== null && before.get(i.id) !== i.image);
      const status = await pool(fresh, 6, (i) => headStatus(collectibleImageUrl(file.cdragonPatch, i.image as string), net));
      const missing = fresh.filter((_, k) => status[k] !== 200);
      log(`${file.type} : ${fresh.length} nouvelles illustrations, ${missing.length} manquantes`);
      if (missing.length) warnings.push(`${file.type} : ${missing.length} illustration(s) manquante(s) : ${missing.slice(0, 20).map((i) => i.id).join(', ')}`);
    }

    const texts = { emote: formatItems(emote), icon: formatItems(icon), releases: `${JSON.stringify(ReleasesFileSchema.parse(releases.file))}\n` };
    const ref = (text: string) => ({ path: collectiblesFilePath(sha256(text)), contentHash: sha256(text) });
    const typeRef = (file: CollectiblesFile, text: string) => ({
      ...ref(text),
      total: file.items.length,
      withRarity: file.items.filter((i) => i.rarityId).length,
      withTeam: file.items.filter((i) => i.team).length,
    });
    const manifest = CollectiblesManifestSchema.parse({
      schemaVersion: COLLECTIBLES_SCHEMA_VERSION,
      cdragonPatch,
      emote: typeRef(emote, texts.emote),
      icon: typeRef(icon, texts.icon),
      releases: { ...ref(texts.releases), skins: releases.skins, champions: releases.champions },
    } satisfies CollectiblesManifest);
    const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
    if (previous && (await readTextOrNull(join(opts.root, COLLECTIBLES_CURRENT))) === manifestText) return { status: 'unchanged', manifest, warnings };

    // Fichiers d'abord, manifeste en dernier ; les fichiers du manifeste précédent restent servis aux pages ouvertes.
    const keep = new Set<string>();
    for (const type of ['emote', 'icon', 'releases'] as const) {
      await writeAtomic(join(opts.root, 'public', manifest[type].path), texts[type]);
      keep.add(manifest[type].path);
      if (previous) keep.add(previous.manifest[type].path);
    }
    await writeAtomic(join(opts.root, COLLECTIBLES_CURRENT), manifestText);
    for (const name of await readdir(join(opts.root, COLLECTIBLES_DIR))) {
      if (!keep.has(`/collectibles-files/${name}`)) await rm(join(opts.root, COLLECTIBLES_DIR, name), { force: true });
    }
    return { status: 'published', manifest, warnings };
  } catch (e) {
    return { status: 'failed', manifest: null, warnings: [...warnings, `emotes, icônes et dates non synchronisées : ${message(e)}`] };
  }
}
