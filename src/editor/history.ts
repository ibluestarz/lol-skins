// T11 — Pile d'annulation d'un brouillon, pure et générique (testée par history.test.ts).
// 30 états au plus (ticket). Une nouvelle modification efface les états à refaire.
// Des modifications successives de même `tag` (frappe dans le nom d'un rang) en moins de `COALESCE_MS`
// ne forment qu'une entrée : taper « Legendary » ne remplit pas la pile à lui seul.

export const HISTORY_LIMIT = 30;
export const COALESCE_MS = 1000;

export interface HistoryMeta {
  /** Ce qui a été fait, au passé, pour le toast « Undone: … » (ex. « Ahri moved to S »). */
  readonly label: string;
  /** Carte touchée : le focus y revient après Undo / Redo. */
  readonly card?: number | undefined;
  /** Regroupement des modifications rapprochées (ex. `rename:t1`). */
  readonly tag?: string | undefined;
}

export interface HistoryEntry<T> extends HistoryMeta {
  /** État **avant** la modification (dans `past`) ou **après** (dans `future`). */
  readonly state: T;
  readonly id: number;
  readonly at: number;
}

export interface History<T> {
  readonly past: readonly HistoryEntry<T>[];
  readonly future: readonly HistoryEntry<T>[];
}

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [] });

let nextId = 1;

/** Enregistre `before` (l'état remplacé). Renvoie la nouvelle pile et l'id de l'entrée (pour un Undo ciblé). */
export function record<T>(h: History<T>, before: T, meta: HistoryMeta, now: number): { history: History<T>; id: number } {
  const top = h.past.at(-1);
  if (meta.tag && top?.tag === meta.tag && now - top.at < COALESCE_MS && h.future.length === 0) {
    // Même geste prolongé : on garde l'état d'origine, seule l'heure avance.
    return { history: { past: h.past.with(-1, { ...top, ...meta, state: top.state, id: top.id, at: now }), future: [] }, id: top.id };
  }
  const entry: HistoryEntry<T> = { ...meta, state: before, id: nextId++, at: now };
  return { history: { past: [...h.past, entry].slice(-HISTORY_LIMIT), future: [] }, id: entry.id };
}

/** Annule : renvoie l'état à rétablir et l'entrée annulée, ou `null` s'il n'y a rien à annuler. */
export function undo<T>(h: History<T>, current: T): { history: History<T>; state: T; entry: HistoryEntry<T> } | null {
  const entry = h.past.at(-1);
  if (!entry) return null;
  return {
    history: { past: h.past.slice(0, -1), future: [...h.future, { ...entry, state: current }].slice(-HISTORY_LIMIT) },
    state: entry.state,
    entry,
  };
}

/** Refait la dernière modification annulée, ou `null`. */
export function redo<T>(h: History<T>, current: T): { history: History<T>; state: T; entry: HistoryEntry<T> } | null {
  const entry = h.future.at(-1);
  if (!entry) return null;
  return {
    history: { past: [...h.past, { ...entry, state: current }].slice(-HISTORY_LIMIT), future: h.future.slice(0, -1) },
    state: entry.state,
    entry,
  };
}
