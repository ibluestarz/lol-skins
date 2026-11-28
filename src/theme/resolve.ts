// Résolution du thème, sans DOM : partagée par le script inline d'index.html (recopié à la main,
// voir THEME_BOOT_SCRIPT ci-dessous) et par l'application. Testée par resolve.test.ts.

export type Theme = 'dark' | 'light';

/** Clé dédiée au thème, lue par le script inline avant le premier rendu. T11 D1 : elle reste séparée de `league-of-skins:v1`. */
export const THEME_STORAGE_KEY = 'league-of-skins:theme';

/** Couleur de la barre du navigateur mobile, alignée sur `--bg`. */
export const THEME_COLOR: Record<Theme, string> = { dark: '#0A1428', light: '#F7F5F0' };

export function isTheme(value: unknown): value is Theme {
  return value === 'dark' || value === 'light';
}

/**
 * Choix stocké d'abord, sinon préférence système. Sans préférence connue : sombre,
 * l'identité de référence (bleu nuit du client).
 */
export function resolveTheme(stored: unknown, systemPrefersLight: boolean | null): Theme {
  if (isTheme(stored)) return stored;
  return systemPrefersLight === true ? 'light' : 'dark';
}

export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}
