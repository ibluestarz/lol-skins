// T05 — JSON canonique, empreinte de contenu et mise en forme des fichiers publiés.

import { createHash } from 'node:crypto';

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * JSON canonique : clés d'objet triées par point de code, aucun blanc,
 * propriétés `undefined` omises (comme JSON.stringify). Les valeurs du catalogue
 * sont des chaînes, des entiers, des booléens, des tableaux et des objets simples :
 * tout le reste (NaN, Infinity, Date, Map…) est refusé plutôt que sérialisé au hasard.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`nombre non fini : ${value}`);
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v: unknown) => {
      if (v === undefined) throw new TypeError('undefined dans un tableau');
      return canonicalJson(v);
    }).join(',')}]`;
  }
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => byCodePoint(a, b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  throw new TypeError(`valeur non sérialisable : ${typeof value}`);
}

export const sha256 = (text: string): string => `sha256-${createHash('sha256').update(text, 'utf8').digest('hex')}`;

/**
 * `contentHash` d'un catalogue : SHA-256 du JSON canonique de tout le catalogue
 * sauf `contentHash` lui-même. `syncedAt` vit dans le manifeste, jamais ici :
 * mêmes entrées, même empreinte (reprise idempotente, T14).
 */
export function catalogHash(catalog: object): string {
  const rest: Record<string, unknown> = { ...(catalog as Record<string, unknown>) };
  delete rest.contentHash;
  return sha256(canonicalJson(rest));
}

/**
 * Mise en forme lisible et stable des fichiers publiés : une clé de premier niveau
 * par ligne, et un élément par ligne dans les tableaux d'objets. Les diffs de patch
 * restent lisibles (un skin ajouté = une ligne) sans le poids d'un JSON indenté.
 */
export function formatRecords(doc: Record<string, unknown>): string {
  const lines = Object.entries(doc)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => {
      const key = `  ${JSON.stringify(k)}: `;
      if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'object' && x !== null && !Array.isArray(x))) {
        return `${key}[\n${v.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]`;
      }
      return `${key}${JSON.stringify(v)}`;
    });
  return `{\n${lines.join(',\n')}\n}\n`;
}
