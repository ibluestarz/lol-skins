// T08 — Brouillons de la session, en mémoire, indexés par clé de brouillon (`draftKey`).
// Revenir à l'accueil puis rouvrir le même mode retrouve le brouillon. T11 branchera le stockage
// (écriture débouncée, restauration, pile Undo) derrière cette même interface.

import { useCallback, useSyncExternalStore } from 'react';
import { carryOver, type Catalog, type Draft, draftKey, newDraft, type Selection } from '../domain/index.ts';

const drafts = new Map<string, Draft>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(): void {
  for (const l of listeners) l();
}

/** Instantané stable des clés (même tableau tant que rien n'est créé) : `useSyncExternalStore` l'exige. */
let keysSnapshot: readonly string[] = [];
const refreshKeys = (): void => {
  keysSnapshot = Object.freeze([...drafts.keys()]);
};

/** Un brouillon existe-t-il pour cette clé ? Le CTA du sélecteur affiche alors « Open tier list » (T09). */
export function hasDraft(key: string): boolean {
  return drafts.has(key);
}

/** Clés des brouillons de la session, pour le libellé du CTA et les familles des brouillons existants (T09). */
export function useDraftKeys(): readonly string[] {
  return useSyncExternalStore(subscribe, () => keysSnapshot);
}

/**
 * Brouillon voisin (retrait d'une pastille du périmètre, T09) : le brouillon existant de cette clé, rendu
 * tel quel, sinon un nouveau brouillon qui reprend les rangs de `prev` (`carryOver`). Jamais d'écrasement :
 * retirer puis réajouter un champion restaure le brouillon d'origine.
 */
export function openNeighbour(prev: Draft, catalog: Catalog, selection: Selection): { readonly draft: Draft; readonly restored: boolean } {
  const key = draftKey(selection);
  const existing = drafts.get(key);
  if (existing) return { draft: existing, restored: true };
  const draft = carryOver(prev, catalog, selection.mode, selection.scope);
  drafts.set(key, draft);
  refreshKeys();
  notify();
  return { draft, restored: false };
}

/** Brouillon de la clé, créé vide au premier accès. Idempotent : sans effet visible pour React. */
function ensure(catalog: Catalog, selection: Selection): Draft {
  const key = draftKey(selection);
  let draft = drafts.get(key);
  if (!draft) {
    draft = newDraft(catalog, selection.mode, selection.scope);
    drafts.set(key, draft);
    // Pendant un rendu (getSnapshot) : pas de notification, l'instantané des clés suit au prochain abonnement.
    refreshKeys();
    queueMicrotask(notify);
  }
  return draft;
}

export type DraftUpdate = (draft: Draft) => Draft;

/**
 * Brouillon courant et `update(fn)`, où `fn` est une opération pure du domaine.
 * Une opération sans effet renvoie le même objet (T07 R7) : aucun rendu, aucune notification.
 */
export function useDraft(catalog: Catalog, selection: Selection): readonly [Draft, (fn: DraftUpdate) => void] {
  const key = draftKey(selection);
  const draft = useSyncExternalStore(subscribe, () => ensure(catalog, selection));
  const update = useCallback(
    (fn: DraftUpdate) => {
      const current = drafts.get(key);
      if (!current) return;
      const next = fn(current);
      if (next === current) return;
      drafts.set(key, next);
      notify();
    },
    [key],
  );
  return [draft, update] as const;
}
