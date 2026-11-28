// Brouillons, indexés par clé de brouillon (`draftKey`). T08 : en mémoire ; T11 : sauvegardés, restaurés,
// migrés et annulables, derrière la même interface (`useDraft`, `hasDraft`, `useDraftKeys`, `openNeighbour`).
//
// - Au démarrage, le stockage est lu tel quel (sans catalogue) : l'accueil et le sélecteur connaissent les
//   brouillons existants avant le chargement du catalogue.
// - Un brouillon stocké n'est migré qu'à sa première ouverture, une fois le catalogue connu (`migrateDraft`).
//   S'il est illisible, il est mis de côté (`quarantine`) avant d'être remplacé : rien n'est perdu.
// - Chaque modification validée est écrite 300 ms plus tard (débounce), et tout de suite quand la page est
//   masquée ou fermée. Un échec passe l'en-tête en erreur ; le travail reste en mémoire et l'écriture est
//   retentée à la modification suivante.
// - Undo / Redo : 30 états par brouillon (history.ts), pour la session.

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { readStore, setSaveStatus, STORE_KEY, parseStore, type StoreData, writeStore } from '../data/storage.ts';
import {
  carryOver,
  type Catalog,
  type Draft,
  draftKey,
  type MigrateReport,
  migrateDraft,
  type ModeId,
  newDraft,
  rankedKeys,
  type Selection,
  storedRankedCount,
  toStored,
} from '../domain/index.ts';
import { emptyHistory, type History, type HistoryEntry, type HistoryMeta, record, redo as redoStep, undo as undoStep } from './history.ts';

export const SAVE_DEBOUNCE_MS = 300;

const initial = readStore();
// Stockage indisponible dès l'ouverture : l'en-tête le dit avant même la première modification.
if (!initial.ok) setSaveStatus('error');
else if (initial.data.savedAt !== null) setSaveStatus('saved');

/** Contenu stocké connu (au démarrage, puis après chaque écriture ou changement venu d'un autre onglet). */
let stored: StoreData = initial.data;
/** Brouillons ouverts (migrés) ou créés dans cet onglet. */
const drafts = new Map<string, Draft>();
/** Clés à écrire au prochain passage. */
const dirty = new Set<string>();
const quarantine = new Map<string, unknown>();
const lastScope: Record<string, string> = {};
const histories = new Map<string, History<Draft>>();
/** Brouillons restaurés depuis le stockage, dont le toast « Draft restored » n'a pas encore été montré. */
const restoreNotices = new Map<string, MigrateReport>();
/** Brouillons créés par report (`carryOver`) depuis la dernière sélection du mode, dont le toast n'a pas été montré. */
const carryNotices = new Set<string>();
/** Brouillons repris d'un autre onglet : rouverts sans toast « Draft restored ». */
const silent = new Set<string>();

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(): void {
  for (const l of listeners) l();
}

// ------------------------------------------------------------------ écriture

let timer: ReturnType<typeof setTimeout> | null = null;
let lastScopeDirty = false;

/** Écrit tout de suite ce qui attend. Sans effet s'il n'y a rien à écrire. */
export function flush(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  if (!dirty.size && !quarantine.size && !lastScopeDirty) return;
  const written = writeStore({
    drafts: new Map([...dirty].flatMap((k) => {
      const d = drafts.get(k);
      return d ? [[k, toStored(d)] as const] : [];
    })),
    quarantine,
    lastScope,
    now: new Date(),
  });
  if (!written) {
    setSaveStatus('error');
    return;
  }
  stored = written;
  dirty.clear();
  quarantine.clear();
  lastScopeDirty = false;
  setSaveStatus('saved');
  notify();
}

function scheduleSave(): void {
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(flush, SAVE_DEBOUNCE_MS);
}

function markDirty(key: string): void {
  dirty.add(key);
  scheduleSave();
}

if (typeof window !== 'undefined') {
  // Fermeture ou passage en arrière-plan (mobile) dans les 300 ms qui suivent une action : rien ne se perd.
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  // Un autre onglet a écrit : on reprend ses brouillons, sauf ceux que cet onglet a modifiés et pas encore écrits.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORE_KEY && event.key !== null) return;
    const { data, corrupt } = parseStore(event.newValue);
    if (corrupt) return;
    let changed = false;
    for (const key of new Set([...Object.keys(stored.drafts), ...Object.keys(data.drafts)])) {
      if (dirty.has(key)) continue;
      if (JSON.stringify(stored.drafts[key]) === JSON.stringify(data.drafts[key])) continue;
      // Rouvert à la prochaine lecture, migré depuis la nouvelle version ; son historique ne s'applique plus.
      if (drafts.delete(key)) silent.add(key);
      histories.delete(key);
      changed = true;
    }
    stored = { ...data, drafts: { ...data.drafts } };
    if (changed) refreshKeys();
    notify();
  });
}

// ------------------------------------------------------------------ clés

/** Instantané stable des clés (même tableau tant que rien ne change) : `useSyncExternalStore` l'exige. */
let keysSnapshot: readonly string[] = [];
function refreshKeys(): void {
  const next = [...new Set([...Object.keys(stored.drafts), ...drafts.keys()])].sort();
  if (next.length === keysSnapshot.length && next.every((k, i) => k === keysSnapshot[i])) return;
  keysSnapshot = Object.freeze(next);
}
refreshKeys();

/** Un brouillon existe-t-il pour cette clé (ouvert ou stocké) ? Le CTA du sélecteur affiche alors « Open tier list » (T09). */
export function hasDraft(key: string): boolean {
  return drafts.has(key) || Object.hasOwn(stored.drafts, key);
}

/** Clés des brouillons (session et stockage), pour le libellé du CTA et les familles des brouillons existants (T09). */
export function useDraftKeys(): readonly string[] {
  return useSyncExternalStore(subscribe, () => keysSnapshot);
}

// ------------------------------------------------------------------ résumés (accueil, sélecteur)

function rankedOf(key: string): number {
  const d = drafts.get(key);
  return d ? rankedKeys(d).length : storedRankedCount(stored.drafts[key]);
}

let summarySnapshot: Readonly<Partial<Record<ModeId, { readonly key: string; readonly ranked: number }>>> = {};
let summaryKey = '';

/** Dernier brouillon ouvert de chaque mode et son nombre de cartes classées (« Draft: N ranked »). */
function summary(): typeof summarySnapshot {
  const scopes = { ...stored.lastScope, ...lastScope };
  const entries = Object.entries(scopes).map(([mode, key]) => [mode, { key, ranked: rankedOf(key) }] as const);
  const id = JSON.stringify(entries);
  if (id !== summaryKey) {
    summaryKey = id;
    summarySnapshot = Object.freeze(Object.fromEntries(entries));
  }
  return summarySnapshot;
}

export function useDraftSummary(): typeof summarySnapshot {
  return useSyncExternalStore(subscribe, summary);
}

/** Dernière clé de brouillon ouverte pour ce mode (le sélecteur la coche si l'URL n'en donne pas). */
export function lastScopeOf(mode: ModeId): string | undefined {
  return lastScope[mode] ?? stored.lastScope[mode];
}

// ------------------------------------------------------------------ ouverture

/** Modes à périmètre : `best` et `full` n'ont qu'une clé chacun, rien à reporter. */
const SCOPED_MODES: ReadonlySet<ModeId> = new Set<ModeId>(['lines', 'single', 'multi', 'rarity']);

/** Dernier brouillon ouvert du même mode (autre clé), migré sans être enregistré, ou `null`. */
function previousOfMode(catalog: Catalog, selection: Selection, key: string): Draft | null {
  if (!SCOPED_MODES.has(selection.mode)) return null;
  const prevKey = lastScopeOf(selection.mode);
  if (prevKey === undefined || prevKey === key) return null;
  const open = drafts.get(prevKey);
  if (open) return open;
  if (!Object.hasOwn(stored.drafts, prevKey)) return null;
  const result = migrateDraft(prevKey, stored.drafts[prevKey], catalog);
  return result.ok ? result.draft : null;
}

/**
 * Brouillon de la clé : déjà ouvert, sinon restauré (et migré) depuis le stockage, sinon créé vide.
 * Appelé pendant un rendu (getSnapshot) : pas de notification synchrone.
 */
function ensure(catalog: Catalog, selection: Selection): Draft {
  const key = draftKey(selection);
  const open = drafts.get(key);
  if (open) return open;
  let draft: Draft | null = null;
  if (Object.hasOwn(stored.drafts, key)) {
    const raw = stored.drafts[key];
    const result = migrateDraft(key, raw, catalog);
    if (result.ok) {
      draft = result.draft;
      if (result.report.ranked > 0 && !silent.delete(key)) restoreNotices.set(key, result.report);
      if (result.report.changed) markDirty(key);
    } else {
      // Illisible pour cette version : copié à part avant d'être remplacé par un brouillon neuf.
      quarantine.set(key, raw);
      scheduleSave();
    }
  }
  if (!draft) {
    // Sélection inédite (CLAUDE.md, hypothèse 1 ; prototype `openEditor`) : rangs et placements communs repris
    // du dernier brouillon de ce mode. Le brouillon d'origine n'est jamais modifié.
    const prev = previousOfMode(catalog, selection, key);
    if (prev) {
      draft = carryOver(prev, catalog, selection.mode, selection.scope);
      carryNotices.add(key);
      // Comme openNeighbour : un brouillon sans carte classée n'est écrit qu'à sa première modification.
      if (rankedKeys(draft).length) markDirty(key);
    }
  }
  draft ??= newDraft(catalog, selection.mode, selection.scope);
  drafts.set(key, draft);
  refreshKeys();
  queueMicrotask(notify);
  return draft;
}

/**
 * Brouillon voisin (retrait d'une pastille du périmètre, T09) : le brouillon existant de cette clé, rendu
 * tel quel, sinon un nouveau brouillon qui reprend les rangs de `prev` (`carryOver`). Jamais d'écrasement :
 * retirer puis réajouter un champion restaure le brouillon d'origine.
 */
export function openNeighbour(prev: Draft, catalog: Catalog, selection: Selection): { readonly draft: Draft; readonly restored: boolean } {
  const key = draftKey(selection);
  if (hasDraft(key)) return { draft: ensure(catalog, selection), restored: true };
  const draft = carryOver(prev, catalog, selection.mode, selection.scope);
  drafts.set(key, draft);
  refreshKeys();
  if (rankedKeys(draft).length) markDirty(key);
  notify();
  return { draft, restored: false };
}

/** Toast « New selection… » : une seule fois, à la création d'un brouillon par report. */
export function takeCarryNotice(key: string): boolean {
  return carryNotices.delete(key);
}

/** Toast « Draft restored » : une seule fois par brouillon et par session. */
export function takeRestoreNotice(key: string): MigrateReport | null {
  const report = restoreNotices.get(key) ?? null;
  restoreNotices.delete(key);
  return report;
}

// ------------------------------------------------------------------ modification

export type DraftUpdate = (draft: Draft) => Draft;
/** Sans `meta` : modification hors historique (ne devrait pas arriver dans l'éditeur). */
export type UpdateDraft = (fn: DraftUpdate, meta?: HistoryMeta) => number | null;

const EMPTY_HISTORY = emptyHistory<Draft>();

function commit(key: string, fn: DraftUpdate, meta?: HistoryMeta): number | null {
  const current = drafts.get(key);
  if (!current) return null;
  const next = fn(current);
  if (next === current) return null;
  let id: number | null = null;
  if (meta) {
    const r = record(histories.get(key) ?? EMPTY_HISTORY, current, meta, performance.now());
    histories.set(key, r.history);
    id = r.id;
  }
  drafts.set(key, next);
  markDirty(key);
  notify();
  return id;
}

export interface HistoryControls {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Libellé de ce qu'annulerait / referait le bouton (« Undo: Ahri moved to S »). */
  readonly undoLabel: string | null;
  readonly redoLabel: string | null;
  readonly undo: () => HistoryEntry<Draft> | null;
  readonly redo: () => HistoryEntry<Draft> | null;
  /** Annule l'entrée `id` seulement si c'est encore la dernière (Undo d'un toast). */
  readonly undoIfLast: (id: number) => boolean;
}

function step(key: string, dir: 'undo' | 'redo'): HistoryEntry<Draft> | null {
  const current = drafts.get(key);
  const h = histories.get(key);
  if (!current || !h) return null;
  const r = dir === 'undo' ? undoStep(h, current) : redoStep(h, current);
  if (!r) return null;
  histories.set(key, r.history);
  drafts.set(key, r.state);
  markDirty(key);
  notify();
  return r.entry;
}

/**
 * Brouillon courant et `update(fn, meta)`, où `fn` est une opération pure du domaine.
 * Une opération sans effet renvoie le même objet (T07 R7) : aucun rendu, aucune écriture, aucune entrée d'historique.
 * `update` renvoie l'id de l'entrée d'historique créée (ou fusionnée), sinon `null`.
 */
export function useDraft(catalog: Catalog, selection: Selection): readonly [Draft, UpdateDraft] {
  const key = draftKey(selection);
  const draft = useSyncExternalStore(subscribe, () => ensure(catalog, selection));
  const update = useCallback<UpdateDraft>((fn, meta) => commit(key, fn, meta), [key]);
  const mode = selection.mode;
  useEffect(() => {
    if (lastScopeOf(mode) === key) return;
    lastScope[mode] = key;
    lastScopeDirty = true;
    scheduleSave();
  }, [mode, key]);
  return [draft, update] as const;
}

export function useHistory(key: string): HistoryControls {
  const h = useSyncExternalStore(subscribe, () => histories.get(key) ?? EMPTY_HISTORY);
  const undo = useCallback(() => step(key, 'undo'), [key]);
  const redo = useCallback(() => step(key, 'redo'), [key]);
  const undoIfLast = useCallback(
    (id: number) => {
      if (histories.get(key)?.past.at(-1)?.id !== id) return false;
      return step(key, 'undo') !== null;
    },
    [key],
  );
  return {
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
    undoLabel: h.past.at(-1)?.label ?? null,
    redoLabel: h.future.at(-1)?.label ?? null,
    undo,
    redo,
    undoIfLast,
  };
}
