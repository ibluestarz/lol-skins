import { findMode, type ModeInfo } from '../home/modes.ts';

/** `/select/:mode` : seuls les modes à périmètre ont un sélecteur (Full et Best n'en ont pas). */
export function resolveSelectRoute(id: string | undefined): ModeInfo | undefined {
  const mode = findMode(id);
  return mode?.entry === 'select' ? mode : undefined;
}

export type EditRoute = { kind: 'ok'; mode: ModeInfo } | { kind: 'select-first'; mode: ModeInfo } | { kind: 'not-found' };

/**
 * `/edit/:mode/:scope?` (T09 encode le périmètre dans `scope`). Full et Best n'ont pas de périmètre ;
 * un mode à périmètre ouvert sans périmètre renvoie à son sélecteur.
 */
export function resolveEditRoute(id: string | undefined, scope: string | undefined): EditRoute {
  const mode = findMode(id);
  if (!mode) return { kind: 'not-found' };
  if (mode.entry === 'edit') return scope === undefined ? { kind: 'ok', mode } : { kind: 'not-found' };
  return scope === undefined ? { kind: 'select-first', mode } : { kind: 'ok', mode };
}
