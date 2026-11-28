import { useRef } from 'react';
import { useAnnounce } from '../feedback/context.ts';
import { otherTheme } from '../theme/resolve.ts';
import { setTheme } from '../theme/theme.ts';
import { useTheme } from '../theme/useTheme.ts';

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Bascule en un clic (maquette : .los-icon-btn, soleil en sombre, lune en clair). Le libellé décrit l'action
 * (« Switch to light mode ») ; le changement est annoncé (« Switched to light mode. »).
 * Seul l'attribut de <html> change : rien n'est remonté, le focus et le défilement restent en place.
 */
export function ThemeToggle() {
  const theme = useTheme();
  const next = otherTheme(theme);
  const announce = useAnnounce();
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

    announce(`Switched to ${target} mode.`);
  }

  return (
    <button ref={ref} type="button" className="los-icon-btn" aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`} onClick={toggle}>
      {theme === 'dark' ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />
        </svg>
      )}
    </button>
  );
}
