import type { HeaderVariant } from '../components/Header.tsx';

/** Données statiques d'une route, lues par le layout via useMatches(). */
export interface RouteHandle {
  header: HeaderVariant;
  /** Fil de la barre pour une page hors mode (ex. « About »). */
  crumb?: string;
}

export function isRouteHandle(value: unknown): value is RouteHandle {
  return typeof value === 'object' && value !== null && 'header' in value;
}
