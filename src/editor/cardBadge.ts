import { createContext } from 'react';
import type { CardView } from '../domain/index.ts';

/**
 * Badge de gamme d'une carte (T09) : fourni par l'éditeur en mode `lines` à plusieurs familles, `null` ailleurs.
 * Passé par contexte pour ne pas traverser TierRow, Pool et le DragOverlay.
 */
export const CardBadgeContext = createContext<(view: CardView) => string | null>(() => null);

/** Sortie d'une carte (« Patch 26.23 »), ajoutée à son infobulle (T19) ; `null` si elle est inconnue. */
export const CardReleaseContext = createContext<(view: CardView) => string | null>(() => null);
