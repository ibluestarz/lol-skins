// T20 — Nom d'un patch, sans zod (partagé par les scripts et l'application, voir images.ts).

/** Ordre d'un patch des données (« 9.2 » avant « 10.1 ») : jamais une comparaison de textes. */
export function patchOrder(patch: string): number {
  const [major = 0, minor = 0] = patch.split('.').map(Number);
  return major * 1000 + minor;
}

/**
 * Nom du patch dans les notes de Riot. Depuis 2025 les données (15.x, 16.x) et les notes (25.x, 26.x) diffèrent. En 2025 :
 * 25.S1.1 à 25.S1.3, puis 25.04 (avec un zéro) ; en 2026 : 26.1 (data/skin-releases.json).
 */
export function riotPatchName(patch: string): string {
  const [major = 0, minor = 0] = patch.split('.').map(Number);
  if (major < 15) return patch;
  if (major === 15) return minor <= 3 ? `25.S1.${minor}` : `25.${String(minor).padStart(2, '0')}`;
  return `${major + 10}.${minor}`;
}
