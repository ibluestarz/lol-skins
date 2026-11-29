// T14 — Scénarios de répétition : transformations des sources lues par la synchro (après le cache).
// Ils simulent, sur les vraies données, les cas que le workflow doit savoir traiter : un skin pas encore
// sorti, des gammes publiées en retard, un jeu invalide, une source de gammes en panne.
// Pur : aucune lecture de fichier, aucun réseau. Utilisés par les tests et par `catalog:rehearsal`.

import type { SourceName } from './sync.ts';

export type Scenario =
  /** Retire un skin de Data Dragon : état « avant le patch ». */
  | { kind: 'drop-skin'; skinId: number }
  /** Vide `skinLines` d'un skin dans CommunityDragon : gammes publiées en retard. */
  | { kind: 'strip-lines'; skinId: number }
  /** Retire la base d'un champion : jeu invalide (une base par champion, T01). */
  | { kind: 'drop-base'; alias: string }
  /** skinlines.json répond 503 : repli sur la dernière table vérifiée (E6). */
  | { kind: 'skinlines-503' };

export class SourceUnavailableError extends Error {
  override name = 'SourceUnavailableError';
}

/** `drop-skin:50050,strip-lines:50050,drop-base:Swain,skinlines-503` → scénarios. */
export function parseScenarios(spec: string | undefined): Scenario[] {
  if (!spec) return [];
  return spec.split(',').filter(Boolean).map((part): Scenario => {
    const [kind, arg = ''] = part.split(':');
    switch (kind) {
      case 'drop-skin':
      case 'strip-lines': {
        const skinId = Number(arg);
        if (!Number.isInteger(skinId) || skinId < 1000) throw new Error(`scénario ${part} : skinId entier ≥ 1000 attendu`);
        return { kind, skinId };
      }
      case 'drop-base':
        if (!/^[A-Za-z0-9]+$/.test(arg)) throw new Error(`scénario ${part} : alias Data Dragon attendu`);
        return { kind, alias: arg };
      case 'skinlines-503':
        return { kind };
      default:
        throw new Error(`scénario inconnu : ${part} (drop-skin, strip-lines, drop-base, skinlines-503)`);
    }
  });
}

interface RawFull { data: Record<string, { id: string; skins: { id: string; num: number }[] }> }

const clone = <T>(v: T): T => structuredClone(v);

/** Transformation à passer à `syncCatalog({ transformSource })`. Ne modifie jamais l'objet reçu. */
export function scenarioTransform(scenarios: readonly Scenario[]): ((name: SourceName, json: unknown) => unknown) | undefined {
  if (!scenarios.length) return undefined;
  return (name, json) => {
    if (name === 'cdSkinlines' && scenarios.some((s) => s.kind === 'skinlines-503')) {
      throw new SourceUnavailableError('skinlines.json → HTTP 503 (scénario skinlines-503)');
    }
    if (name === 'championFull') {
      const full = clone(json) as RawFull;
      for (const s of scenarios) {
        if (s.kind === 'drop-skin') {
          for (const c of Object.values(full.data)) c.skins = c.skins.filter((k) => Number(k.id) !== s.skinId);
        }
        if (s.kind === 'drop-base') {
          const c = full.data[s.alias];
          if (!c) throw new Error(`scénario drop-base : champion ${s.alias} absent de championFull.json`);
          c.skins = c.skins.filter((k) => k.num !== 0);
        }
      }
      return full;
    }
    if (name === 'cdSkins') {
      const dropped = new Set(scenarios.flatMap((s) => (s.kind === 'drop-skin' ? [String(s.skinId)] : [])));
      const cd = Object.fromEntries(Object.entries(clone(json) as Record<string, { skinLines?: unknown }>).filter(([k]) => !dropped.has(k)));
      for (const s of scenarios) {
        if (s.kind === 'strip-lines') {
          const entry = cd[String(s.skinId)];
          if (!entry) throw new Error(`scénario strip-lines : skin ${s.skinId} absent de skins.json`);
          entry.skinLines = null;
        }
      }
      return cd;
    }
    return json;
  };
}
