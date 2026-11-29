// T15 — Adresses que l'application sait servir, partagées avec le Worker (worker/index.ts) : toute autre
// adresse reçoit la page « Page not found » avec un vrai statut HTTP 404 (au lieu d'un 200 d'application monopage).
// Mêmes règles que le routeur (src/app/router.tsx) et que resolveSelectRoute / resolveEditRoute.
import { resolveEditRoute, resolveSelectRoute } from './modeRoutes.ts';

/** `true` si le routeur rend une vraie page pour `pathname` (périmètre invalide compris : la page l'explique). */
export function isKnownRoute(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '/' || path === '/about') return true;
  const parts = path.split('/').slice(1);
  if (parts.some((p) => p === '')) return false;
  const [head, mode, scope, ...rest] = parts;
  if (rest.length) return false;
  if (head === 'select') return scope === undefined && resolveSelectRoute(mode) !== undefined;
  if (head === 'edit') return resolveEditRoute(mode, scope).kind !== 'not-found';
  return false;
}
