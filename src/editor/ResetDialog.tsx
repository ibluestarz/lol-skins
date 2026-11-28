import { useId } from 'react';
import { Dialog } from '../components/Dialog.tsx';
import { type Draft, rankedKeys } from '../domain/index.ts';

interface ResetDialogProps {
  open: boolean;
  /** Brouillon au moment de l'ouverture : le texte ne change pas pendant la fermeture. */
  draft: Draft;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Confirmation de « Reset » (prototype : confirm, `role=alertdialog`). Ce qui change est dit avant ; l'action
 * reste annulable ensuite (toast avec Undo).
 */
export function ResetDialog({ open, draft, onConfirm, onClose }: ResetDialogProps) {
  const titleId = useId();
  const n = rankedKeys(draft).length;
  const text =
    n === 1
      ? 'The 1 ranked card goes back to Unranked. Your tiers, title and skin choices are kept, and you can undo right after.'
      : `All ${n.toLocaleString('en')} ranked cards go back to Unranked. Your tiers, title and skin choices are kept, and you can undo right after.`;
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} describedBy={`${titleId}-text`} role="alertdialog">
      <h2 className="los-h3" id={titleId}>
        Reset this tier list?
      </h2>
      <p className="los-note" id={`${titleId}-text`}>
        {text}
      </p>
      <div className="los-actions">
        <button type="button" className="los-btn los-btn-danger" data-autofocus onClick={onConfirm}>
          Reset tier list
        </button>
        <button type="button" className="los-btn los-btn-quiet" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
