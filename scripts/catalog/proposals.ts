// T14 — Propositions de familles pour les lignes CommunityDragon inconnues de scripts/family-map.json.
//
// Rien n'est publié sans relecture : les skins d'une ligne inconnue sont publiés tout de suite sans cette famille
// (ils restent jouables dans tous les autres modes), et ces propositions partent en PR. Un identifiant de famille
// est une clé de brouillon (docs/regles.md §5.1) : il est proposé ici, mais figé par la personne qui fusionne.
// Pur : aucune lecture de fichier, aucun réseau.

import { FAMILY_ID_RE } from '../../src/catalog/schema.ts';
import type { FamilyEntry, FamilyMap, ReconcileReport } from './families.ts';
import type { TargetFamilies } from './families-check.ts';

/**
 * Nom de base d'une ligne : sans accents ni casse, sans sous-titre (« : … »), sans année, saison,
 * chiffre romain ou numéro. « Star Guardian 2026 », « Pentakill III: The Lost Chapter » → « star guardian », « pentakill ».
 */
export function baseName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/:.*$/, '')
    .replace(/\b(season|act|chapter|vol|volume)\s*\d+\b/g, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/\b(ii|iii|iv|v|vi|vii|viii|ix|x)\b/g, ' ')
    .replace(/\d+/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

/** Identifiant proposé depuis le nom affiché (« Faerie Court » → `faerie-court`). */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type Proposal =
  | { kind: 'extend'; lineId: number; lineName: string; familyId: string; familyName: string; skins: number[] }
  | { kind: 'new'; lineId: number; lineName: string; familyId: string; familyName: string; skins: number[]; ambiguous: string[] }
  | { kind: 'skipped'; lineId: number; lineName: null; skins: number[]; reason: string };

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Pour chaque ligne inconnue : la rattacher à une famille existante de même nom de base (nom de la famille ou
 * d'une de ses lignes dans skinlines.json), sinon créer une famille au nom de skinlines.json.
 */
export function proposeFamilies(
  map: FamilyMap,
  unknownLines: ReconcileReport['unknownLines'],
  skinlines: readonly { id: number; name: string }[] | null,
  opts: { today: string; cdragonPatch: string },
): { map: FamilyMap; proposals: Proposal[] } {
  const lineName = new Map((skinlines ?? []).map((l) => [l.id, l.name]));
  const families: FamilyEntry[] = map.families.map((f) => ({ ...f, ...(f.lines ? { lines: [...f.lines] } : {}) }));
  const keysOf = (f: FamilyEntry): Set<string> =>
    new Set([f.name, ...(f.lines ?? []).map((l) => lineName.get(l)).filter((n): n is string => n !== undefined)].map(baseName).filter(Boolean));
  const proposals: Proposal[] = [];

  for (const u of [...unknownLines].sort((a, b) => a.lineId - b.lineId)) {
    const name = u.name ?? lineName.get(u.lineId) ?? null;
    if (name === null) {
      proposals.push({ kind: 'skipped', lineId: u.lineId, lineName: null, skins: u.skins, reason: 'nom inconnu (skinlines.json indisponible) : reproposée au prochain passage' });
      continue;
    }
    const key = baseName(name);
    const matches = key ? families.filter((f) => f.lines && keysOf(f).has(key)) : [];
    const [only] = matches;
    if (matches.length === 1 && only) {
      only.lines = [...(only.lines ?? []), u.lineId].sort((a, b) => a - b);
      proposals.push({ kind: 'extend', lineId: u.lineId, lineName: name, familyId: only.id, familyName: only.name, skins: u.skins });
      continue;
    }
    const taken = new Set(families.map((f) => f.id));
    let id = slugify(name);
    if (!FAMILY_ID_RE.test(id)) id = `line-${u.lineId}`;
    if (taken.has(id)) id = `${id}-${u.lineId}`;
    families.push({
      id,
      name,
      lines: [u.lineId],
      note: `Ajoutée par la synchro (T14) : ligne ${u.lineId} « ${name} », patch ${opts.cdragonPatch}. Identifiant à confirmer avant fusion.`,
    });
    proposals.push({ kind: 'new', lineId: u.lineId, lineName: name, familyId: id, familyName: name, skins: u.skins, ambiguous: matches.map((f) => f.id) });
  }
  families.sort((a, b) => byCodePoint(a.id, b.id));
  const changed = proposals.some((p) => p.kind !== 'skipped');
  return {
    map: changed ? { ...map, validatedAt: opts.today, cdragonPatch: opts.cdragonPatch, families } : map,
    proposals,
  };
}

/** Ajoute à la liste cible les familles proposées hors liste (« extra »), sans doublon, à la suite. */
export function addTargets(target: TargetFamilies, names: readonly string[]): { target: TargetFamilies; added: string[] } {
  const have = new Set(target.families);
  const added = names.filter((n) => !have.has(n));
  return { target: added.length ? { ...target, families: [...target.families, ...added] } : target, added };
}

const esc = (s: string): string => s.replace(/\|/g, '\\|');

/** Corps de la PR : de quoi relire chaque proposition sans ouvrir les sources. */
export function renderProposals(input: {
  version: string;
  proposals: readonly Proposal[];
  added: readonly string[];
  skinName: (id: number) => string;
  familyCounts: (id: string) => { skins: number; champions: number; listed: boolean } | null;
}): string {
  const out = [
    `Propositions de la synchro du catalogue (T14) pour \`${input.version}\`. Les skins concernés sont **déjà publiés** dans tous les modes ; seule leur gamme attend cette PR.`,
    '',
    'À relire avant de fusionner : chaque identifiant de famille devient une clé de brouillon (docs/regles.md §5.1) et ne doit plus changer ensuite. La fusion déclenche la publication (workflow Catalog).',
    '',
  ];
  const rows = input.proposals.filter((p) => p.kind !== 'skipped');
  if (rows.length) {
    out.push('## Lignes CommunityDragon inconnues', '', '| Ligne | Nom (skinlines.json) | Proposition | Famille | Skins / champions | Proposée | Skins concernés |', '|---:|---|---|---|---:|---|---|');
    for (const p of rows) {
      const c = input.familyCounts(p.familyId);
      const what = p.kind === 'extend' ? 'prolonge une famille' : `nouvelle famille${p.ambiguous.length ? ` (ambiguë : ${p.ambiguous.join(', ')})` : ''}`;
      out.push(`| ${p.lineId} | ${esc(p.lineName)} | ${what} | \`${p.familyId}\` ${esc(p.familyName)} | ${c ? `${c.skins} / ${c.champions}` : '—'} | ${c?.listed ? '✔' : '✘'} | ${p.skins.map((s) => `${s} ${esc(input.skinName(s))}`).join('<br>')} |`);
    }
    out.push('');
  }
  const skipped = input.proposals.flatMap((p) => (p.kind === 'skipped' ? [p] : []));
  if (skipped.length) out.push('## Non proposées', '', ...skipped.map((p) => `- Ligne ${p.lineId} (${p.skins.join(', ')}) : ${p.reason}`), '');
  if (input.added.length) {
    out.push('## Ajoutées à `data/target-families.json`', '', 'Familles qui atteignent le seuil de 6 champions (ou plus) et sont donc proposées dans Skin Lines :', '', ...input.added.map((n) => `- ${esc(n)}`), '');
  }
  out.push('Comptes détaillés : `reports/families-diff.md` dans cette PR.', '');
  return out.join('\n');
}
