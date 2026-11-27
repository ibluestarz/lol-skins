// Mouvement : préférence « reduced motion » et transitions de vue (View Transitions API).
// base.css coupe déjà les animations CSS ; ces aides couvrent ce que le CSS ne voit pas
// (animations de dnd-kit, défilement programmé, transitions de vue).

import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

const QUERY = '(prefers-reduced-motion: reduce)';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches;
}

function subscribe(onChange: () => void): () => void {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener('change', onChange);
  return () => {
    mql.removeEventListener('change', onChange);
  };
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

/** `smooth`, sauf si l'utilisateur a demandé moins de mouvement. */
export const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? 'auto' : 'smooth');

/**
 * Applique une mise à jour d'état React dans une transition de vue (les rangs glissent à leur nouvelle
 * place au lieu de sauter). Sans l'API, ou avec « reduced motion », la mise à jour est immédiate.
 * La promesse se résout une fois le DOM à jour : c'est le moment de déplacer le focus.
 */
export function withViewTransition(update: () => void): Promise<void> {
  if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
    update();
    return Promise.resolve();
  }
  const transition = document.startViewTransition(() => {
    flushSync(update);
  });
  return transition.updateCallbackDone.catch(() => undefined);
}
