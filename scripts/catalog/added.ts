// T20 — Patch d'ajout au jeu des emotes et des icônes (docs/catalogue.md §10.4) : premier patch dont les archives
// contiennent l'ID. C'est un ajout aux fichiers du jeu, pas une date de sortie : l'interface dit « Date added ».
// - emotes : CommunityDragon, `summoner-emotes.json` de chaque patch ;
// - icônes : Data Dragon, `profileicon.json` de la dernière version de chaque patch.
// Historique versionné (data/collectible-patches.json) : un patch enregistré n'est jamais changé par la synchro.

import { z } from 'zod';
import type { Added } from '../../src/catalog/collectibles.ts';
import { patchOrder } from '../../src/catalog/patchName.ts';
import { getJson, HttpError, type NetOptions, pool } from './net.ts';

export const ADDED_PATH = 'data/collectible-patches.json';
/** Types suivis ici ; les objets du jeu ont leur propre historique (items.ts, T22). */
export type AddedType = 'emote' | 'icon';
/** Première archive de chaque type. Celle des emotes est vide : le point de départ est exact. */
export const FIRST_PATCH: Readonly<Record<AddedType, string>> = { emote: '7.11', icon: '3.6' };
/** Une archive qui perd plus de 5 % de ses objets est traitée comme manquante. */
const MAX_DROP = 0.05;

const PatchSchema = z.string().regex(/^\d+\.\d+$/);
const IdsSchema = z.array(z.int().min(0));
const TypeHistorySchema = z.strictObject({
  /** Dernier patch lu ; `null` : historique à construire. */
  scanned: PatchSchema.nullable(),
  /** Patchs sans archive utilisable : les objets vus juste après sont « au plus tard » de ce patch suivant. */
  gaps: z.array(PatchSchema),
  /** IDs relus à la main, laissés sans date : réattribués à un autre objet, ou d'abord publiés avec une image provisoire. */
  undated: IdsSchema,
  patches: z.array(z.strictObject({ patch: PatchSchema, atLatest: z.literal(true).optional(), ids: IdsSchema })),
});
export type TypeHistory = z.infer<typeof TypeHistorySchema>;
export const AddedHistorySchema = z.strictObject({ $comment: z.string(), emote: TypeHistorySchema, icon: TypeHistorySchema });
export type AddedHistory = z.infer<typeof AddedHistorySchema>;

export const formatAdded = (h: AddedHistory): string => {
  const part = (t: TypeHistory): string =>
    `{\n    "scanned": ${JSON.stringify(t.scanned)},\n    "gaps": ${JSON.stringify(t.gaps)},\n    "undated": ${JSON.stringify(t.undated)},\n    "patches": [${t.patches.length ? `\n${t.patches.map((p) => `      ${JSON.stringify(p)}`).join(',\n')}\n    ` : ''}]\n  }`;
  return `{\n  "$comment": ${JSON.stringify(h.$comment)},\n  "emote": ${part(h.emote)},\n  "icon": ${part(h.icon)}\n}\n`;
};

const EmoteIdsSchema = z.array(z.looseObject({ id: z.int().min(0), name: z.string().optional(), inventoryIcon: z.string().optional() }));
/** D'anciennes versions ont aussi une clé « placeholder » : ignorée. */
const IconIdsSchema = z.looseObject({ data: z.record(z.string(), z.unknown()) });

/**
 * Gabarit d'emote, par son nom ou son image : l'objet définitif n'est pas encore là. En 16.21, 5208 s'appelait
 * « Mystery Emote » avec une image « …placeholder…do_not_translate… », avant de devenir « K/DA Poro ».
 */
const isTemplate = (e: { name?: string | undefined; inventoryIcon?: string | undefined }): boolean =>
  !e.name?.trim() || e.name.includes('DO NOT TRANSLATE') || /placeholder|\/SummonerEmotes\/Templates\//i.test(e.inventoryIcon ?? '');

/** IDs présents dans une archive, sans les gabarits d'emotes. */
export const idsOf: Readonly<Record<AddedType, (raw: unknown) => number[]>> = {
  emote: (raw) => EmoteIdsSchema.parse(raw).filter((e) => !isTemplate(e)).map((e) => e.id),
  icon: (raw) => Object.keys(IconIdsSchema.parse(raw).data).filter((k) => /^\d+$/.test(k)).map(Number),
};

export interface Snapshot {
  readonly patch: string;
  /** `null` : pas d'archive pour ce patch. */
  readonly ids: readonly number[] | null;
}

/**
 * Ajoute des relevés, du plus ancien au plus récent, à partir du dernier patch lu (compris : il a pu s'enrichir depuis).
 * Un ID déjà enregistré ne bouge jamais, même s'il disparaît puis revient.
 */
export function recordSnapshots(history: TypeHistory, snapshots: readonly Snapshot[]): TypeHistory {
  const known = new Set(history.patches.flatMap((p) => p.ids));
  const patches = history.patches.map((p) => ({ ...p, ids: [...p.ids] }));
  const gaps = [...history.gaps];
  let scanned = history.scanned;
  // Rien avant le premier relevé, ou un trou juste avant : le patch exact est inconnu.
  let uncertain = scanned === null || gaps.includes(scanned);
  let size = 0;
  for (const { patch, ids } of snapshots) {
    if (scanned !== null && patchOrder(patch) < patchOrder(scanned)) continue;
    const usable = ids !== null && ids.length >= size * (1 - MAX_DROP);
    size = ids?.length ?? size;
    if (!ids || !usable) {
      // Le patch `scanned` a déjà été lu : sa relecture manquée n'est pas un trou, mais ce qui suit peut en venir.
      if (patch !== scanned) gaps.push(patch);
      uncertain = true;
      scanned = patch;
      continue;
    }
    const fresh = [...new Set(ids)].filter((id) => !known.has(id)).sort((a, b) => a - b);
    for (const id of fresh) known.add(id);
    if (fresh.length) {
      const same = patches.find((p) => p.patch === patch);
      if (same) same.ids = [...same.ids, ...fresh].sort((a, b) => a - b);
      else patches.push({ patch, ...(uncertain ? { atLatest: true as const } : {}), ids: fresh });
    }
    uncertain = false;
    scanned = patch;
  }
  return { ...history, scanned, gaps, patches };
}

/** Patch d'ajout par ID, sans ceux de `undated`. */
export function addedIndex(history: TypeHistory): ReadonlyMap<number, Added> {
  const undated = new Set(history.undated);
  const map = new Map<number, Added>();
  for (const { patch, atLatest, ids } of history.patches) {
    for (const id of ids) if (!undated.has(id)) map.set(id, atLatest ? { patch, atLatest } : { patch });
  }
  return map;
}

const VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json';

/** Dernière version Data Dragon de chaque patch, dans l'ordre des patchs (la liste de Riot va du plus récent au plus ancien). */
export function lastVersions(raw: unknown): Map<string, string> {
  const last = new Map<string, string>();
  for (const v of z.array(z.string()).parse(raw)) {
    const patch = /^([1-9]\d*\.\d+)\./.exec(v)?.[1];
    if (patch && !last.has(patch)) last.set(patch, v);
  }
  return new Map([...last].sort(([a], [b]) => patchOrder(a) - patchOrder(b)));
}

/**
 * Historique à jour pour le patch courant (`ids` : sa liste, déjà lue). Lit aussi chaque patch manqué depuis le
 * dernier relevé. Un 404 est un trou ; toute autre erreur est levée et rien n'avance.
 */
export async function updateHistory(type: AddedType, history: TypeHistory, current: { patch: string; ids: readonly number[] }, net: NetOptions): Promise<TypeHistory> {
  const { scanned } = history;
  if (scanned !== null && patchOrder(current.patch) < patchOrder(scanned)) return history; // retour en arrière des sources
  if (scanned === current.patch) return recordSnapshots(history, [current]);
  const from = patchOrder(scanned ?? FIRST_PATCH[type]);
  const todo = [...lastVersions(await getJson(VERSIONS_URL, net))].filter(([p]) => patchOrder(p) >= from && patchOrder(p) < patchOrder(current.patch));
  const past = await pool(todo, 6, async ([patch, version]): Promise<Snapshot> => {
    const url = type === 'emote'
      ? `https://raw.communitydragon.org/${patch}/plugins/rcp-be-lol-game-data/global/default/v1/summoner-emotes.json`
      : `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/profileicon.json`;
    try {
      return { patch, ids: idsOf[type](await getJson(url, net)) };
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return { patch, ids: null };
      throw e;
    }
  });
  return recordSnapshots(history, [...past, current]);
}
