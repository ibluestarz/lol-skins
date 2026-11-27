// T05/T06 — Accès typé à l'implémentation de référence T01 (scripts/rules-examples.mjs).

import { buildCatalog as buildT01 } from '../rules-examples.mjs';
import type { FamilyMap } from './families.ts';

export interface ReferenceSkin {
  skinId: number;
  rarityId: string | null;
  familyIds: string[];
}

export interface ReferenceFamily {
  id: string;
  skinCount: number;
  championCount: number;
  pinned: boolean;
  listed: boolean;
}

/** IDs retenus par le contrat T01 (§2), triés. `skinlines` vide : seules les entrées comptent ici. */
export function buildReferenceIds(full: unknown, cdSkins: unknown): number[] {
  const ref = buildT01(full, cdSkins, []) as { skins: { skinId: number }[] };
  return ref.skins.map((s) => s.skinId);
}

/** Rareté et familles de chaque skin selon la référence T01, avec la même table (T06). */
export function buildReference(
  full: unknown,
  cdSkins: unknown,
  familyMap: FamilyMap,
): { skins: ReferenceSkin[]; families: ReferenceFamily[] } {
  const ref = buildT01(full, cdSkins, [], familyMap) as { skins: ReferenceSkin[]; families: ReferenceFamily[] };
  return { skins: ref.skins, families: ref.families };
}
