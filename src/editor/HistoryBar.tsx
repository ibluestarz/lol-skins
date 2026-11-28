import type { HistoryControls } from './draftStore.ts';

interface HistoryBarProps {
  history: HistoryControls;
  canReset: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
}

/** Raccourci affiché selon la plateforme (⌘ sur Apple, Ctrl ailleurs). */
const isApple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = isApple ? '⌘' : 'Ctrl+';

/**
 * Undo, Redo et Reset (T11). Un bouton sans effet reste focalisable (`aria-disabled`) : le focus ne tombe
 * pas sur la page quand la pile se vide sous le doigt. L'infobulle dit ce qui serait annulé.
 */
export function HistoryBar({ history, canReset, onUndo, onRedo, onReset }: HistoryBarProps) {
  return (
    <div className="history-bar" role="toolbar" aria-label="History">
      <button
        id="history-undo"
        type="button"
        className="history-bar__button"
        aria-disabled={!history.canUndo || undefined}
        aria-keyshortcuts="Control+Z Meta+Z"
        title={history.undoLabel ? `Undo: ${history.undoLabel} (${MOD}Z)` : `Nothing to undo (${MOD}Z)`}
        onClick={() => {
          if (history.canUndo) onUndo();
        }}
      >
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
          <path d="M7.5 5 3.5 9l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 9h7.5a4.5 4.5 0 0 1 0 9H9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span>Undo</span>
      </button>
      <button
        id="history-redo"
        type="button"
        className="history-bar__button"
        aria-disabled={!history.canRedo || undefined}
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
        title={history.redoLabel ? `Redo: ${history.redoLabel} (${MOD}${isApple ? '⇧Z' : 'Y'})` : 'Nothing to redo'}
        onClick={() => {
          if (history.canRedo) onRedo();
        }}
      >
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
          <path d="m12.5 5 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 9H8.5a4.5 4.5 0 0 0 0 9H11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span>Redo</span>
      </button>
      <span className="history-bar__sep" aria-hidden="true" />
      <button
        id="history-reset"
        type="button"
        className="history-bar__button history-bar__button--reset"
        aria-disabled={!canReset || undefined}
        aria-haspopup="dialog"
        title={canReset ? 'Reset this tier list' : 'Nothing to reset'}
        onClick={() => {
          if (canReset) onReset();
        }}
      >
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
          <path d="M4 10a6 6 0 1 0 1.8-4.3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M4 3.5v3.2h3.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>Reset</span>
      </button>
    </div>
  );
}
