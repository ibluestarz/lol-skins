// T19 — Synchronisation des emotes, des icônes et des dates de sortie (docs/catalogue.md §10) :
// public/collectibles/current.json + public/collectibles-files/<empreinte>.json.
//
// Séparée du catalogue des skins : une source en panne ou suspecte garde la dernière version publiée de sa partie,
// et ne bloque jamais la publication des skins. Une métadonnée absente n'écarte jamais un objet.

import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import {
  type Added,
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
import { collectibleImageOf } from '../../src/catalog/images.ts';
import { isItemMode } from '../../src/catalog/itemModes.ts';
import type { Catalog, RarityId } from '../../src/catalog/schema.ts';
import { ADDED_PATH, addedIndex, type AddedType, AddedHistorySchema, formatAdded, idsOf, updateHistory } from './added.ts';
import { sha256 } from './canonical-json.ts';
import { type FetchLike, getJson, getText, headStatus, HttpError, type NetOptions, pool } from './net.ts';
import { readTextOrNull } from './published.ts';
import {
  buildItems,
  formatItemHistory,
  ITEM_HISTORY_PATH,
  ITEM_RULES_PATH,
  ItemHistorySchema,
  itemFileUrl,
  ItemRulesSchema,
  scanItems,
  updateItemHistory,
} from './items.ts';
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

interface Published {
  manifest: CollectiblesManifest;
  emote: CollectiblesFile;
  icon: CollectiblesFile;
  /** Absent avant T22. */
  item?: CollectiblesFile;
  releases: ReleasesFile;
}

async function readPublishedCollectibles(root: string): Promise<Published | null> {
  const text = await readTextOrNull(join(root, COLLECTIBLES_CURRENT));
  if (text === null) return null;
  const manifest = CollectiblesManifestSchema.parse(JSON.parse(text));
  const load = async (ref: { path: string; contentHash: string }): Promise<unknown> => {
    const body = await readFile(join(root, 'public', ref.path), 'utf8');
    if (sha256(body) !== ref.contentHash) throw new Error(`${ref.path} : empreinte différente du manifeste`);
    return JSON.parse(body) as unknown;
  };
  // Les schémas ignorent les champs inconnus (pages ouvertes) ; un fichier publié, lui, ne doit en avoir aucun.
  const strict = <T>(schema: z.ZodType<T>, raw: unknown): T => {
    const parsed = schema.parse(raw);
    if (!isDeepStrictEqual(parsed, raw)) throw new Error('champ inconnu dans un fichier publié');
    return parsed;
  };
  strict(CollectiblesManifestSchema, JSON.parse(text));
  return {
    manifest,
    emote: strict(CollectiblesFileSchema, await load(manifest.emote)),
    icon: strict(CollectiblesFileSchema, await load(manifest.icon)),
    ...(manifest.item ? { item: strict(CollectiblesFileSchema, await load(manifest.item)) } : {}),
    releases: strict(ReleasesFileSchema, await load(manifest.releases)),
  };
}

/** `pnpm catalog:validate` : schémas, empreintes, IDs uniques par type et triés, totaux. */
export async function validateCollectibles(root: string): Promise<{ manifest: CollectiblesManifest | null; errors: string[] }> {
  try {
    const p = await readPublishedCollectibles(root);
    if (!p) return { manifest: null, errors: [`${COLLECTIBLES_CURRENT} absent`] };
    const errors: string[] = [];
    for (const type of ['emote', 'icon', 'item'] as const) {
      const file = p[type];
      const ref = p.manifest[type];
      if (!file || !ref) {
        errors.push(`${type} : absent du manifeste`);
        continue;
      }
      const items = file.items;
      if (file.type !== type || items.some((i) => i.type !== type)) errors.push(`${type} : type d’objet inattendu`);
      if (items.some((i) => (type === 'item') !== (i.item !== undefined))) errors.push(`${type} : champ « item » réservé aux objets du jeu`);
      const modes = items.flatMap((i) => (i.item ? [...Object.keys(i.item.modes), ...i.item.now] : []));
      if (modes.some((m) => !isItemMode(m))) errors.push(`${type} : mode inconnu (${modes.filter((m) => !isItemMode(m)).join(', ')})`);
      if (items.some((i) => i.item?.now.some((m) => i.item?.modes[m] !== file.cdragonPatch))) errors.push(`${type} : mode actuel sans le patch du fichier`);
      if (items.some((i, k) => k > 0 && i.id <= (items[k - 1] as Collectible).id)) errors.push(`${type} : IDs en double ou non triés`);
      if (ref.total !== items.length || ref.withRarity !== items.filter((i) => i.rarityId).length || ref.withTeam !== items.filter((i) => i.team).length || (ref.withAdded ?? 0) !== items.filter((i) => i.added).length) errors.push(`${type} : totaux du manifeste différents du fichier`);
    }
    return { manifest: p.manifest, errors };
  } catch (e) {
    return { manifest: null, errors: [`emotes, icônes et objets : ${message(e)}`] };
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

/**
 * Patchs d'ajout (T20). `current` : listes lues à ce passage (absentes pour une source en panne). Une archive en panne
 * n'avance pas l'historique de son type ; un historique illisible garde les patchs déjà publiés.
 */
async function updateAdded(
  root: string,
  current: Partial<Record<AddedType, { patch: string; ids: readonly number[] }>>,
  previous: Partial<Record<AddedType, CollectiblesFile>> | null,
  net: NetOptions,
  warnings: string[],
): Promise<Record<AddedType, ReadonlyMap<number, Added>>> {
  try {
    const path = join(root, ADDED_PATH);
    const text = await readFile(path, 'utf8');
    const history = AddedHistorySchema.parse(JSON.parse(text));
    for (const type of ['emote', 'icon'] as const) {
      const now = current[type];
      if (!now) continue;
      try {
        history[type] = await updateHistory(type, history[type], now, net);
      } catch (e) {
        warnings.push(`${type} : archives illisibles, patchs d’ajout inchangés : ${message(e)}`);
      }
    }
    const next = formatAdded(history);
    if (next !== text) await writeAtomic(path, next);
    return { emote: addedIndex(history.emote), icon: addedIndex(history.icon) };
  } catch (e) {
    warnings.push(`${ADDED_PATH} illisible, patchs d’ajout publiés gardés : ${message(e)}`);
    const published = (type: AddedType) => new Map(previous?.[type]?.items.flatMap((i) => (i.added ? [[i.id, i.added] as const] : [])));
    return { emote: published('emote'), icon: published('icon') };
  }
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
    const current: Partial<Record<AddedType, { patch: string; ids: readonly number[] }>> = {};
    // Historique des objets (T22) : écrit seulement si la liste est publiée, après les autres fichiers de données.
    const itemHistory: { text: string | null } = { text: null };
    const [builtEmote, builtIcon, item, universe] = await Promise.all([
      part('emote', async () => {
        const raw = await getJson(`${base}/summoner-emotes.json`, net);
        current.emote = { patch: cdragonPatch, ids: idsOf.emote(raw) };
        return buildEmotes(raw, teams);
      }),
      part('icon', async () => {
        const [icons, dd] = await Promise.all([
          getJson(`${base}/summoner-icons.json`, net),
          getJson(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/profileicon.json`, net),
        ]);
        current.icon = { patch: version.split('.').slice(0, 2).join('.'), ids: idsOf.icon(dd) };
        return buildIcons(icons, dd, teams);
      }),
      part('item', async () => {
        const [historyText, rulesText, raw] = await Promise.all([
          readFile(join(opts.root, ITEM_HISTORY_PATH), 'utf8'),
          readFile(join(opts.root, ITEM_RULES_PATH), 'utf8'),
          getJson(itemFileUrl(version), net),
        ]);
        const patch = version.split('.').slice(0, 2).join('.');
        const history = await updateItemHistory(ItemHistorySchema.parse(JSON.parse(historyText)), { patch, version, items: scanItems(raw, patch) }, net);
        const items = buildItems(history, ItemRulesSchema.parse(JSON.parse(rulesText)));
        const next = formatItemHistory(history);
        if (next !== historyText) itemHistory.text = next;
        return items;
      }),
      getJson(UNIVERSE_URL, net).catch((e: unknown) => {
        warnings.push(`Riot Universe indisponible, dates des champions gardées : ${message(e)}`);
        return null;
      }),
    ]);
    // Une liste rejetée (objets perdus) ne compte pas comme un relevé.
    if (builtEmote === previous?.emote) delete current.emote;
    if (builtIcon === previous?.icon) delete current.icon;
    const added = await updateAdded(opts.root, current, previous, net, warnings);
    const withAdded = (file: CollectiblesFile, type: AddedType): CollectiblesFile => ({
      ...file,
      items: file.items.map((i) => {
        const item = { ...i };
        delete item.added;
        const patch = added[type].get(i.id);
        return patch ? { ...item, added: patch } : item;
      }),
    });
    const emote = withAdded(builtEmote, 'emote');
    const icon = withAdded(builtIcon, 'icon');
    const notes = await updateSkinReleases(opts, net, warnings);
    const releases = buildReleases(opts.catalog, notes, universe, previous?.releases ?? null);
    if (releases.conflicting.length) warnings.push(`skins annoncés par deux notes, laissés sans date : ${releases.conflicting.join(', ')}`);

    // Illustrations des nouveaux objets : signalées si elles manquent. La carte affiche alors son nom et reste classable.
    for (const file of [emote, icon, item]) {
      const before = new Map(previous?.[file.type]?.items.map((i) => [i.id, i.image]));
      const fresh = file.items.filter((i) => i.image !== null && before.get(i.id) !== i.image);
      const status = await pool(fresh, 6, (i) => headStatus(collectibleImageOf(file.type, file.cdragonPatch, i.image as string), net));
      const missing = fresh.filter((_, k) => status[k] !== 200);
      log(`${file.type} : ${fresh.length} nouvelles illustrations, ${missing.length} manquantes`);
      if (missing.length) warnings.push(`${file.type} : ${missing.length} illustration(s) manquante(s) : ${missing.slice(0, 20).map((i) => i.id).join(', ')}`);
    }

    const texts = { emote: formatItems(emote), icon: formatItems(icon), item: formatItems(item), releases: `${JSON.stringify(ReleasesFileSchema.parse(releases.file))}\n` };
    const ref = (text: string) => ({ path: collectiblesFilePath(sha256(text)), contentHash: sha256(text) });
    const typeRef = (file: CollectiblesFile, text: string) => ({
      ...ref(text),
      total: file.items.length,
      withRarity: file.items.filter((i) => i.rarityId).length,
      withTeam: file.items.filter((i) => i.team).length,
      withAdded: file.items.filter((i) => i.added).length,
    });
    const manifest = CollectiblesManifestSchema.parse({
      schemaVersion: COLLECTIBLES_SCHEMA_VERSION,
      cdragonPatch,
      emote: typeRef(emote, texts.emote),
      icon: typeRef(icon, texts.icon),
      item: typeRef(item, texts.item),
      releases: { ...ref(texts.releases), skins: releases.skins, champions: releases.champions },
    } satisfies CollectiblesManifest);
    const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
    if (itemHistory.text !== null && item !== previous?.item) await writeAtomic(join(opts.root, ITEM_HISTORY_PATH), itemHistory.text);
    if (previous && (await readTextOrNull(join(opts.root, COLLECTIBLES_CURRENT))) === manifestText) return { status: 'unchanged', manifest, warnings };

    // Fichiers d'abord, manifeste en dernier ; les fichiers du manifeste précédent restent servis aux pages ouvertes.
    const keep = new Set<string>();
    for (const type of ['emote', 'icon', 'item', 'releases'] as const) {
      const ref = manifest[type];
      if (!ref) throw new Error(`${type} : absent du manifeste construit`);
      await writeAtomic(join(opts.root, 'public', ref.path), texts[type]);
      keep.add(ref.path);
      const before = previous?.manifest[type];
      if (before) keep.add(before.path);
    }
    await writeAtomic(join(opts.root, COLLECTIBLES_CURRENT), manifestText);
    for (const name of await readdir(join(opts.root, COLLECTIBLES_DIR))) {
      if (!keep.has(`/collectibles-files/${name}`)) await rm(join(opts.root, COLLECTIBLES_DIR, name), { force: true });
    }
    return { status: 'published', manifest, warnings };
  } catch (e) {
    return { status: 'failed', manifest: null, warnings: [...warnings, `emotes, icônes, objets et dates non synchronisées : ${message(e)}`] };
  }
}
