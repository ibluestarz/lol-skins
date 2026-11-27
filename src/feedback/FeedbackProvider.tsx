import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnnounceContext, ToastContext, type ToastOptions } from './context.ts';
import './Toast.css';

const DEFAULT_DURATION = 8000;
const EXIT_MS = 200;

interface ActiveToast extends Required<Pick<ToastOptions, 'message' | 'duration'>> {
  key: number;
  id: string | undefined;
  action: ToastOptions['action'];
  leaving: boolean;
}

/**
 * Deux régions vivantes, toujours présentes dans le DOM pour être annoncées de façon fiable :
 * une annonce invisible (polite) et la zone des toasts (role=status), visible.
 */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [announcement, setAnnouncement] = useState('');
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const counter = useRef(0);

  const announce = useCallback((message: string) => {
    // Vider puis remplir : un message identique au précédent est relu.
    setAnnouncement('');
    requestAnimationFrame(() => {
      setAnnouncement(message);
    });
  }, []);

  const showToast = useCallback((options: ToastOptions) => {
    counter.current += 1;
    setToast({
      key: counter.current,
      id: options.id,
      message: options.message,
      duration: options.duration ?? DEFAULT_DURATION,
      action: options.action,
      leaving: false,
    });
  }, []);

  const dismiss = useCallback(() => {
    setToast((t) => (t ? { ...t, leaving: true } : t));
  }, []);

  return (
    <AnnounceContext value={announce}>
      <ToastContext value={showToast}>
        {children}
        <div className="visually-hidden" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>
        <div className="toast-region" role="status" aria-live="polite">
          {toast && <Toast key={toast.id ?? toast.key} toast={toast} onDismiss={dismiss} onGone={() => { setToast(null); }} />}
        </div>
      </ToastContext>
    </AnnounceContext>
  );
}

function Toast({ toast, onDismiss, onGone }: { toast: ActiveToast; onDismiss: () => void; onGone: () => void }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(toast.duration);
  const ref = useRef<HTMLDivElement>(null);

  // Pause au survol et pendant que le focus est dans le toast (WCAG 2.2.1, temps réglable).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pause = () => { setPaused(true); };
    const resume = (event: Event) => {
      if (event instanceof FocusEvent && el.contains(event.relatedTarget as Node | null)) return;
      if (event.type === 'pointerleave' && el.contains(document.activeElement)) return;
      setPaused(false);
    };
    el.addEventListener('pointerenter', pause);
    el.addEventListener('pointerleave', resume);
    el.addEventListener('focusin', pause);
    el.addEventListener('focusout', resume);
    return () => {
      el.removeEventListener('pointerenter', pause);
      el.removeEventListener('pointerleave', resume);
      el.removeEventListener('focusin', pause);
      el.removeEventListener('focusout', resume);
    };
  }, []);

  // Un toast remplacé (même id) repart pour une durée complète.
  useEffect(() => {
    remaining.current = toast.duration;
  }, [toast.key, toast.duration]);

  useEffect(() => {
    if (toast.leaving) {
      const t = window.setTimeout(onGone, EXIT_MS);
      return () => { window.clearTimeout(t); };
    }
    if (paused) return;
    const started = performance.now();
    const t = window.setTimeout(onDismiss, remaining.current);
    return () => {
      window.clearTimeout(t);
      remaining.current = Math.max(0, remaining.current - (performance.now() - started));
    };
  }, [paused, toast.leaving, toast.key, onDismiss, onGone]);

  return (
    <div ref={ref} className="toast" data-leaving={toast.leaving || undefined}>
      <span className="toast__dot" aria-hidden="true" />
      <p className="toast__message" key={toast.key}>{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          className="toast__action"
          onClick={() => {
            toast.action?.onAction();
            onDismiss();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="toast__close" aria-label="Dismiss notification" onClick={onDismiss}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
