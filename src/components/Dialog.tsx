import { type ReactNode, useEffect, useRef } from 'react';

interface DialogProps {
  open: boolean;
  /** Appelé quand le dialogue s'est fermé, quelle qu'en soit la raison (bouton, Échap, clic sur le fond). */
  onClose: () => void;
  /** Id du titre visible (`aria-labelledby`). */
  labelledBy: string;
  describedBy?: string;
  className?: string;
  /** `alertdialog` pour une confirmation destructrice (Reset). */
  role?: 'dialog' | 'alertdialog';
  children: ReactNode;
}

/**
 * Dialogue modal natif (`<dialog>` + `showModal()`) : piège du focus, Échap, fond (`::backdrop`) et
 * inertie du reste de la page sont fournis par le navigateur. À la fermeture, le navigateur rend le focus
 * à l'élément qui l'avait avant ; l'appelant peut le déplacer ensuite (carte déplacée, rang supprimé).
 * Habillé en .los-pop (maquette) : apparition animée, panneau bas sous 700 px avec sa poignée.
 * Le contenu reste monté après la fermeture (pour l'animation de sortie) : l'appelant le réinitialise par `key`.
 */
export function Dialog({ open, onClose, labelledBy, describedBy, className, role, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Focus initial choisi par le contenu (ex. le rang actuel) plutôt que le premier bouton.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleClose = () => {
      onCloseRef.current();
    };
    // Un clic sur le fond atteint le <dialog> lui-même, hors de son contenu.
    const handleClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
      if (!inside) dialog.close();
    };
    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('click', handleClick);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('click', handleClick);
    };
  }, []);

  return (
    <dialog ref={ref} className={className ? `los-pop ${className}` : 'los-pop'} role={role} aria-labelledby={labelledBy} aria-describedby={describedBy}>
      <span className="los-grip" aria-hidden="true" />
      {children}
    </dialog>
  );
}

interface DialogHeaderProps {
  titleId: string;
  title: ReactNode;
  /** Sous-titre (maquette : .los-muted sous le titre). */
  children?: ReactNode;
  onClose: () => void;
}

/** En-tête d'un dialogue (maquette : .los-pop-head) : titre, sous-titre, bouton de fermeture 44 × 44. */
export function DialogHeader({ titleId, title, children, onClose }: DialogHeaderProps) {
  return (
    <div className="los-pop-head">
      <div>
        <h2 id={titleId} className="los-h3">
          {title}
        </h2>
        {children}
      </div>
      <CloseButton onClose={onClose} />
    </div>
  );
}

export function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="los-icon-btn" aria-label="Close" onClick={onClose}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}
