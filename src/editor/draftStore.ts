// T08 — Brouillons de la session, en mémoire, indexés par clé de brouillon (`draftKey`).
// Revenir à l'accueil puis rouvrir le même mode retrouve le brouillon. T11 branchera le stockage
// (écriture débouncée, restauration, pile Undo) derrière cette même interface.

import { useCallback, useSyncExternalStore } from 'react';
import { type Catalog, type Draft, draftKey, newDraft, type Selection } from '../domain/index.ts';

const drafts = new Map<string, Draft>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Brouillon de la clé, créé vide au premier accès. Idempotent : sans effet visible pour React. */
function ensure(catalog: Catalog, selection: Selection): Draft {
  const key = draftKey(selection);
  let draft = drafts.get(key);
  if (!draft) {
    draft = newDraft(catalog, selection.mode, selection.scope);
    drafts.set(key, draft);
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
      for (const l of listeners) l();
    },
    [key],
  );
  return [draft, update] as const;
}
