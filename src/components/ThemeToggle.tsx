import { useRef } from 'react';
import { useToast } from '../feedback/context.ts';
import { otherTheme, type Theme } from '../theme/resolve.ts';
import { setTheme } from '../theme/theme.ts';
import { useTheme } from '../theme/useTheme.ts';
import './ThemeToggle.css';

const LABEL: Record<Theme, string> = { dark: 'Dark', light: 'Light' };

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Bascule en un clic. Le libellé décrit l'action (« Switch to light mode »).
 * Seul l'attribut de <html> change : rien n'est remonté, le focus et le défilement restent en place.
 */
export function ThemeToggle() {
  const theme = useTheme();
  const next = otherTheme(theme);
  const showToast = useToast();
  const ref = useRef<HTMLButtonElement>(null);

  function toggle() {
    const target = next;
    const root = document.documentElement;
    const button = ref.current;

    if (typeof document.startViewTransition !== 'function' || prefersReducedMotion() || !button) {
      setTheme(target);
    } else {
      // Révélation circulaire depuis le bouton (le centre, pour que le clavier ait le même effet que la souris).
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      root.classList.add('is-theme-switching');
      const transition = document.startViewTransition(() => {
        setTheme(target);
      });
      transition.ready
        .then(() => {
          root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: 420, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' },
          );
        })
        .catch(() => undefined);
      transition.finished
        .finally(() => {
          root.classList.remove('is-theme-switching');
        })
        .catch(() => undefined);
    }

    showToast({ id: 'theme', message: `${LABEL[target]} mode on`, duration: 3000 });
  }

  return (
    <button
      ref={ref}
      type="button"
      className="theme-toggle"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={toggle}
    >
      <svg className="theme-toggle__icon theme-toggle__sun" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.75" />
        <path
          d="M12 2.75v2M12 19.25v2M2.75 12h2M19.25 12h2M5.46 5.46l1.41 1.41M17.13 17.13l1.41 1.41M5.46 18.54l1.41-1.41M17.13 6.87l1.41-1.41"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
      <svg className="theme-toggle__icon theme-toggle__moon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        <path
          d="M20.25 14.6A8.25 8.25 0 0 1 9.4 3.75a8.25 8.25 0 1 0 10.85 10.85Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
