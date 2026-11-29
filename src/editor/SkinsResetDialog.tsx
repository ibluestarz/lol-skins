import { useId } from 'react';
import { Dialog } from '../components/Dialog.tsx';
import { chosenSkinCount, type Draft } from '../domain/index.ts';

interface SkinsResetDialogProps {
  open: boolean;
  /** Brouillon au moment de l'ouverture : le texte ne change pas pendant la fermeture. */
  draft: Draft;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Confirmation de « Reset skins » (mode Best, demande du 29/11) : ce qui change est dit avant, et l'action reste
 * annulable ensuite (toast avec Undo). Même gabarit que la confirmation de « Reset ».
 */
export function SkinsResetDialog({ open, draft, onConfirm, onClose }: SkinsResetDialogProps) {
  const titleId = useId();
  const n = chosenSkinCount(draft);
  const text =
    n === 1
      ? '1 champion shows a chosen skin. It goes back to its base skin; tiers and positions don’t change, and you can undo right after.'
      : `${n} champions show a chosen skin. They all go back to their base skin; tiers and positions don’t change, and you can undo right after.`;
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} describedBy={`${titleId}-text`} role="alertdialog">
      <h2 className="los-h3" id={titleId}>
        Reset every skin to base?
      </h2>
      <p className="los-note" id={`${titleId}-text`}>
        {text}
      </p>
      <div className="los-actions">
        <button type="button" className="los-btn los-btn-danger" data-autofocus onClick={onConfirm}>
          Reset skins
        </button>
        <button type="button" className="los-btn los-btn-quiet" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
