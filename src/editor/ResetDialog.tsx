import { useId } from 'react';
import { Dialog, DialogHeader } from '../components/Dialog.tsx';
import { type Draft, rankedKeys } from '../domain/index.ts';

interface ResetDialogProps {
  open: boolean;
  /** Brouillon au moment de l'ouverture : le texte ne change pas pendant l'animation de sortie. */
  draft: Draft;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmation de « Reset » (T11) : ce qui sera perdu est dit avant ; l'action reste annulable ensuite. */
export function ResetDialog({ open, draft, onConfirm, onClose }: ResetDialogProps) {
  const titleId = useId();
  const n = rankedKeys(draft).length;
  const choices = Object.keys(draft.choice).length;
  const cards = n === 1 ? '1 ranked card' : `${n.toLocaleString('en')} ranked cards`;
  const lost = [
    n > 0 ? `${cards} will return to Unranked` : null,
    choices > 0 ? `${choices === 1 ? '1 skin choice' : `${choices} skin choices`} will go back to the base skin` : null,
    'the tiers will go back to S, A, B, C and D',
  ].filter((s): s is string => s !== null);
  const sentence = lost.length > 1 ? `${lost.slice(0, -1).join(', ')} and ${lost.at(-1) ?? ''}` : (lost[0] ?? '');
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} describedBy={`${titleId}-warn`} className="reset-dialog">
      <DialogHeader titleId={titleId} title="Reset this tier list?" onClose={onClose}>
        <p className="dialog__lead" id={`${titleId}-warn`}>
          {sentence.charAt(0).toUpperCase() + sentence.slice(1)}. You can undo it right after.
        </p>
      </DialogHeader>
      <footer className="dialog__foot">
        {/* Focus initial sur l'option sûre : Entrée par réflexe ne réinitialise pas. */}
        <button type="button" className="button" data-autofocus onClick={onClose}>
          Keep tier list
        </button>
        <button type="button" className="button button--danger" onClick={onConfirm}>
          Reset
        </button>
      </footer>
    </Dialog>
  );
}
