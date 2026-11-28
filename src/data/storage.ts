// T11 — Stockage local des brouillons sous `league-of-skins:v1`.
//
// Format : `{ v: 1, drafts: { [draftKey]: StoredDraft }, lastScope: { [mode]: draftKey }, quarantine, savedAt }`.
// - Le thème reste sous sa propre clé (`league-of-skins:theme`, T04) : le script inline d'index.html la lit
//   avant le premier rendu, sans analyser tous les brouillons (décision T11 D1).
// - Chaque écriture relit le stockage et ne remplace que les brouillons modifiés par cet onglet : deux onglets
//   qui travaillent sur des brouillons différents ne s'écrasent pas (D4).
// - Un contenu illisible n'est jamais effacé : il est recopié sous `league-of-skins:v1:corrupt` avant que
//   la première écriture ne le remplace.
// - Toute erreur du navigateur (stockage bloqué, quota, navigation privée stricte) devient l'état « error »,
//   jamais une exception : le travail reste en mémoire.
//
// Aucun accès au DOM hors `localStorage` : testable sous Node avec un faux stockage (storage.test.ts).

import { z } from 'zod';

export const STORE_KEY = 'league-of-skins:v1';
export const CORRUPT_KEY = `${STORE_KEY}:corrupt`;
export const STORE_VERSION = 1;

const StoreSchema = z.looseObject({
  v: z.literal(STORE_VERSION),
  drafts: z.record(z.string(), z.unknown()),
  lastScope: z.record(z.string(), z.string()).optional(),
  /** Brouillons illisibles par cette version (clé ou périmètre inconnus, schéma plus récent) : gardés tels quels. */
  quarantine: z.record(z.string(), z.unknown()).optional(),
  savedAt: z.string().optional(),
});

export interface StoreData {
  readonly drafts: Readonly<Record<string, unknown>>;
  readonly lastScope: Readonly<Record<string, string>>;
  readonly quarantine: Readonly<Record<string, unknown>>;
  readonly savedAt: string | null;
}

export const EMPTY_STORE: StoreData = { drafts: {}, lastScope: {}, quarantine: {}, savedAt: null };

function storage(): Storage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null; // Accès refusé (iframe isolée, cookies bloqués) : SecurityError à la lecture de la propriété.
  }
}

/** Analyse le texte stocké. `null` (absent) donne un stockage vide ; un texte illisible donne `corrupt`. */
export function parseStore(text: string | null): { readonly data: StoreData; readonly corrupt: boolean } {
  if (text === null) return { data: EMPTY_STORE, corrupt: false };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { data: EMPTY_STORE, corrupt: true };
  }
  const parsed = StoreSchema.safeParse(json);
  if (!parsed.success) return { data: EMPTY_STORE, corrupt: true };
  const { drafts, lastScope = {}, quarantine = {}, savedAt = null } = parsed.data;
  return { data: { drafts, lastScope, quarantine, savedAt }, corrupt: false };
}

export type ReadResult =
  | { readonly ok: true; readonly data: StoreData }
  /** Stockage indisponible : on travaille en mémoire, l'en-tête l'indique dès l'ouverture. */
  | { readonly ok: false; readonly data: StoreData };

/** Lecture au démarrage. Un contenu illisible est recopié à part (une fois) puis ignoré. */
export function readStore(): ReadResult {
  const ls = storage();
  if (!ls) return { ok: false, data: EMPTY_STORE };
  let text: string | null;
  try {
    text = ls.getItem(STORE_KEY);
  } catch {
    return { ok: false, data: EMPTY_STORE };
  }
  const { data, corrupt } = parseStore(text);
  if (corrupt && text !== null) {
    try {
      if (ls.getItem(CORRUPT_KEY) !== text) ls.setItem(CORRUPT_KEY, text);
    } catch {
      // Pas de place pour la copie : le contenu d'origine reste en place tant que rien n'est écrit.
      return { ok: false, data };
    }
  }
  return { ok: true, data };
}

export interface WriteRequest {
  /** Brouillons modifiés par cet onglet. */
  readonly drafts: ReadonlyMap<string, unknown>;
  /** Brouillons mis de côté par cet onglet (migration impossible). */
  readonly quarantine: ReadonlyMap<string, unknown>;
  /** Derniers périmètres ouverts par cet onglet, par mode. */
  readonly lastScope: Readonly<Record<string, string>>;
  readonly now: Date;
}

/**
 * Fusionne puis écrit. Renvoie le contenu écrit, ou `null` si le navigateur a refusé (l'appelant garde ses
 * modifications « à écrire » et réessaie à la prochaine modification).
 */
export function writeStore(req: WriteRequest): StoreData | null {
  const ls = storage();
  if (!ls) return null;
  try {
    const { data: current } = parseStore(ls.getItem(STORE_KEY));
    const next: StoreData = {
      drafts: { ...current.drafts, ...Object.fromEntries(req.drafts) },
      lastScope: { ...current.lastScope, ...req.lastScope },
      quarantine: { ...current.quarantine, ...Object.fromEntries(req.quarantine) },
      savedAt: req.now.toISOString(),
    };
    ls.setItem(STORE_KEY, JSON.stringify({ v: STORE_VERSION, ...next }));
    return next;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ état de sauvegarde (en-tête)

export type SaveState = 'idle' | 'saved' | 'error';

export interface SaveStatus {
  readonly state: SaveState;
  /** Incrémenté à chaque écriture réussie : déclenche la pulsation visuelle de l'indicateur. */
  readonly saves: number;
}

let status: SaveStatus = { state: 'idle', saves: 0 };
const statusListeners = new Set<() => void>();

export function getSaveStatus(): SaveStatus {
  return status;
}

export function setSaveStatus(state: SaveState): void {
  const next = { state, saves: state === 'saved' ? status.saves + 1 : status.saves };
  if (next.state === status.state && next.saves === status.saves) return;
  status = next;
  for (const l of statusListeners) l();
}

export function subscribeSaveStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}
