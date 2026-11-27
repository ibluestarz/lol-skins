import { createContext, useContext } from 'react';

/** Annonce lue par les lecteurs d'écran, sans rien afficher (changements de page, déplacements…). */
export type Announce = (message: string) => void;

export interface ToastOptions {
  /** Un toast de même id remplace le précédent au lieu de s'empiler (ex. bascules successives). */
  id?: string;
  message: string;
  /** Durée d'affichage en ms (8 s par défaut, design.md). Le minuteur se met en pause au survol et au focus. */
  duration?: number;
  /** Action facultative (« Undo » en T08). */
  action?: { label: string; onAction: () => void };
}

export type ShowToast = (options: ToastOptions) => void;

export const AnnounceContext = createContext<Announce | null>(null);
export const ToastContext = createContext<ShowToast | null>(null);

export function useAnnounce(): Announce {
  const announce = useContext(AnnounceContext);
  if (!announce) throw new Error('useAnnounce must be used inside <FeedbackProvider>');
  return announce;
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast must be used inside <FeedbackProvider>');
  return show;
}
