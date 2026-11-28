import { useSyncExternalStore } from 'react';
import { getSaveStatus, subscribeSaveStatus } from '../data/storage.ts';
import './SaveStatus.css';

/**
 * État de sauvegarde de l'en-tête (T11, design.md : `role=status`).
 * Le texte annoncé ne change qu'entre « Saved » et l'erreur : un lecteur d'écran n'entend pas « Saved »
 * après chaque déplacement. Chaque écriture fait seulement pulser la pastille (décorative).
 * `editor` : visible dans l'éditeur ; ailleurs, seule l'erreur s'affiche.
 */
export function SaveStatus({ editor }: { editor: boolean }) {
  const { state, saves } = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, getSaveStatus);
  const error = state === 'error';
  const visible = error || (editor && state === 'saved');
  return (
    <p className="save-status" role="status" data-state={state} data-visible={visible || undefined}>
      {visible && (
        <>
          <span className="save-status__dot" aria-hidden="true" key={error ? 'error' : saves} />
          {error ? (
            <span className="save-status__text">
              <strong>Not saved</strong>
              <span className="save-status__detail"> — browser storage is unavailable. Keep this tab open.</span>
            </span>
          ) : (
            <span className="save-status__text">Saved</span>
          )}
        </>
      )}
    </p>
  );
}
