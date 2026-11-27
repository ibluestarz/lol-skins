import { THEME_COLOR, THEME_STORAGE_KEY, isTheme, resolveTheme, type Theme } from './resolve.ts';

const root = document.documentElement;
const lightQuery = window.matchMedia('(prefers-color-scheme: light)');

function readStored(): string | null {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null; // Stockage bloqué (navigation privée stricte, iframe) : on suit le système.
  }
}

function writeStored(theme: Theme): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Le thème reste appliqué pour la session, simplement non persisté.
  }
}

/** Thème actuellement appliqué (posé par le script inline avant le premier rendu). */
export function getTheme(): Theme {
  const current = root.dataset.theme;
  return isTheme(current) ? current : resolveTheme(readStored(), lightQuery.matches);
}

/** Applique sans persister : attribut, `color-scheme` et couleur de la barre du navigateur. */
export function applyTheme(theme: Theme): void {
  if (root.dataset.theme === theme) return;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

/** Choix explicite de l'utilisateur : appliqué et mémorisé. */
export function setTheme(theme: Theme): void {
  applyTheme(theme);
  writeStored(theme);
}

/** Abonnement aux changements de `data-theme`, quelle qu'en soit l'origine. */
export function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    observer.disconnect();
  };
}

/**
 * Synchronisations hors clic : un autre onglet change le thème, ou le système change
 * alors qu'aucun choix n'est mémorisé. À appeler une fois au démarrage.
 */
export function startThemeSync(): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    applyTheme(resolveTheme(readStored(), lightQuery.matches));
  };
  const onSystem = () => {
    if (!isTheme(readStored())) applyTheme(resolveTheme(null, lightQuery.matches));
  };
  window.addEventListener('storage', onStorage);
  lightQuery.addEventListener('change', onSystem);
  return () => {
    window.removeEventListener('storage', onStorage);
    lightQuery.removeEventListener('change', onSystem);
  };
}
