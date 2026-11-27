import { type ReactNode, useEffect, useRef } from 'react';
import './Dialog.css';

interface DialogProps {
  open: boolean;
  /** Appelé quand le dialogue s'est fermé, quelle qu'en soit la raison (bouton, Échap, clic sur le fond). */
  onClose: () => void;
  /** Id du titre visible (`aria-labelledby`). */
  labelledBy: string;
  describedBy?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Dialogue modal natif (`<dialog>` + `showModal()`) : piège du focus, Échap, fond (`::backdrop`) et
 * inertie du reste de la page sont fournis par le navigateur. À la fermeture, le navigateur rend le focus
 * à l'élément qui l'avait avant ; l'appelant peut le déplacer ensuite (carte déplacée, rang supprimé).
 * Entrée et sortie animées en CSS (`@starting-style`, `allow-discrete`). Panneau bas sous 700 px.
 * Le contenu reste monté après la fermeture (pour l'animation de sortie) : l'appelant le réinitialise par `key`.
 */
export function Dialog({ open, onClose, labelledBy, describedBy, className, children }: DialogProps) {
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
    <dialog ref={ref} className={className ? `dialog ${className}` : 'dialog'} aria-labelledby={labelledBy} aria-describedby={describedBy}>
      {children}
    </dialog>
  );
}

interface DialogHeaderProps {
  titleId: string;
  title: ReactNode;
  children?: ReactNode;
  onClose: () => void;
}

export function DialogHeader({ titleId, title, children, onClose }: DialogHeaderProps) {
  return (
    <header className="dialog__head">
      <div className="dialog__heading">
        <h2 id={titleId} className="dialog__title">
          {title}
        </h2>
        {children}
      </div>
      <button type="button" className="dialog__close" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      </button>
    </header>
  );
}
