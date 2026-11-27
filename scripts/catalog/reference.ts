// T05 — Accès typé à l'implémentation de référence T01 (scripts/rules-examples.mjs, non modifiée).

import { buildCatalog as buildT01 } from '../rules-examples.mjs';

/** IDs retenus par le contrat T01 (§2), triés. `skinlines` vide : seules les entrées comptent ici. */
export function buildReferenceIds(full: unknown, cdSkins: unknown): number[] {
  const ref = buildT01(full, cdSkins, []) as { skins: { skinId: number }[] };
  return ref.skins.map((s) => s.skinId);
}
