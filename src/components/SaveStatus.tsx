import { useSyncExternalStore } from 'react';
import { getSaveStatus, subscribeSaveStatus } from '../data/storage.ts';

/**
 * État de sauvegarde de la barre (T11, maquette : .los-save). Dans l'éditeur : « Saved on this device » dès
 * la première écriture ; l'erreur s'affiche sur toutes les pages. Le texte long est visuel (masqué sous
 * 700 px) ; la version courte, toujours présente, est celle que lisent les lecteurs d'écran.
 */
export function SaveStatus({ editor }: { editor: boolean }) {
  const { state, saves } = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, getSaveStatus);
  const error = state === 'error';
  if (!error && !(editor && state === 'saved')) return null;
  return (
    <span className={error ? 'los-save is-error' : 'los-save'} role="status" data-saves={saves}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8.5" />
        <path d={error ? 'M12 7.5v5.5M12 16v.3' : 'M8 12.3l2.7 2.7L16 9.7'} />
      </svg>
      <span className="los-save-long" aria-hidden="true">
        {error ? 'Not saved — browser storage is unavailable. Keep this tab open.' : 'Saved on this device'}
      </span>
      <span className="los-sr">{error ? 'Not saved: browser storage unavailable' : 'Saved on this device'}</span>
    </span>
  );
}
