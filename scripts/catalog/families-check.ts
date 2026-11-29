// T06 — Comparaison des familles calculées à la liste cible (data/target-families.json).
//
// Pur : le catalogue et la liste sont passés en entrée, le rapport Markdown est rendu sans
// date ni chemin absolu (deux passages identiques donnent le même fichier). La comparaison
// se fait sur le nom affiché, car la liste cible est une liste de noms ; le rattachement des
// skins, lui, reste par ID (scripts/family-map.json).

import { z } from 'zod';
import { type Catalog, FAMILY_THRESHOLD, type Family } from '../../src/catalog/schema.ts';

export const GAP_KINDS = ['missing', 'unlisted', 'extra'] as const;
export type GapKind = (typeof GAP_KINDS)[number];

export const TargetFamiliesSchema = z.strictObject({
  $comment: z.string().optional(),
  /** D'où vient la liste. */
  source: z.string().min(1),
  receivedAt: z.iso.date(),
  families: z.array(z.string().min(1)).min(1),
  /** Écarts acceptés, chacun avec sa justification sourcée. */
  documentedGaps: z.array(
    z.strictObject({ name: z.string().min(1), kind: z.enum(GAP_KINDS), reason: z.string().min(1), source: z.string().min(1) }),
  ),
});
export type TargetFamilies = z.infer<typeof TargetFamiliesSchema>;

export interface FamilyGap {
  name: string;
  kind: GapKind;
  family: Family | null;
  documented: { reason: string; source: string } | null;
}

export interface FamiliesCheck {
  version: string;
  targets: number;
  present: number;
  listed: number;
  gaps: FamilyGap[];
  /** Écarts documentés qui ne se produisent plus : à retirer de la liste. */
  staleDocumented: { name: string; kind: GapKind }[];
  /** Familles proposées hors liste cible, non documentées : non bloquantes, à ajouter par PR (T14). */
  toAdd: string[];
  /** Les familles cibles, dans l'ordre de la liste, avec ce que le catalogue en dit. */
  rows: { name: string; family: Family | null }[];
  ok: boolean;
}

const LABEL: Record<GapKind, string> = {
  missing: 'absente du catalogue',
  unlisted: 'présente mais non proposée',
  extra: 'proposée mais hors liste cible',
};

export function checkFamilies(catalog: Pick<Catalog, 'version' | 'families'>, target: TargetFamilies): FamiliesCheck {
  const byName = new Map<string, Family>();
  for (const f of catalog.families) byName.set(f.name, f);
  const wanted = new Set(target.families);
  const documented = new Map(target.documentedGaps.map((g) => [`${g.kind}:${g.name}`, g]));

  const raw: Omit<FamilyGap, 'documented'>[] = [];
  for (const name of target.families) {
    const f = byName.get(name);
    if (!f) raw.push({ name, kind: 'missing', family: null });
    else if (!f.listed) raw.push({ name, kind: 'unlisted', family: f });
  }
  for (const f of catalog.families) if (f.listed && !wanted.has(f.name)) raw.push({ name: f.name, kind: 'extra', family: f });

  const gaps = raw.map((g): FamilyGap => {
    const d = documented.get(`${g.kind}:${g.name}`);
    return { ...g, documented: d ? { reason: d.reason, source: d.source } : null };
  });
  const seen = new Set(gaps.map((g) => `${g.kind}:${g.name}`));
  const staleDocumented = target.documentedGaps.filter((g) => !seen.has(`${g.kind}:${g.name}`)).map(({ name, kind }) => ({ name, kind }));
  const rows = target.families.map((name) => ({ name, family: byName.get(name) ?? null }));
  return {
    version: catalog.version,
    targets: target.families.length,
    present: rows.filter((r) => r.family).length,
    listed: rows.filter((r) => r.family?.listed).length,
    gaps,
    staleDocumented,
    rows,
    toAdd: gaps.filter((g) => g.kind === 'extra' && !g.documented).map((g) => g.name),
    // Seules une absence ou un passage sous le seuil bloquent (T14) ; « extra » est publiée puis proposée par PR.
    ok: gaps.every((g) => g.documented !== null || g.kind === 'extra'),
  };
}

const esc = (s: string): string => s.replace(/\|/g, '\\|');

export function renderFamiliesDiff(r: FamiliesCheck, target: TargetFamilies): string {
  const undocumented = r.gaps.filter((g) => !g.documented);
  const out: string[] = [
    '# Familles : calcul contre liste cible',
    '',
    `Généré par \`pnpm catalog:check-families\`. Ne pas éditer à la main. Catalogue \`${r.version}\` (\`public/catalog/current.json\`) contre \`data/target-families.json\` (${esc(target.source)}). Règle : une famille est proposée à partir de ${FAMILY_THRESHOLD} champions distincts, ou si elle est \`pinned\` (docs/familles-cibles.md).`,
    '',
    '## Synthèse',
    '',
    '| Contrôle | Résultat |',
    '|---|---:|',
    `| Familles cibles | ${r.targets} |`,
    `| Présentes dans le catalogue | ${r.present} |`,
    `| Présentes et proposées | ${r.listed} |`,
    `| Écarts | ${r.gaps.length} |`,
    `| Écarts non documentés | ${undocumented.length} |`,
    `| Verdict | ${!r.ok ? '✘ écart non documenté' : r.toAdd.length ? `✔ conforme, ${r.toAdd.length} famille(s) à ajouter à la liste cible (PR)` : '✔ conforme'} |`,
    '',
    '## Écarts',
    '',
  ];
  if (!r.gaps.length) out.push('Aucun écart : chaque famille cible est présente et proposée, et aucune autre famille n’est proposée.', '');
  else {
    out.push('| Famille | Écart | Skins | Champions | Justification |', '|---|---|---:|---:|---|');
    for (const g of r.gaps) {
      out.push(`| ${esc(g.name)} | ${LABEL[g.kind]} | ${g.family?.skinCount ?? '—'} | ${g.family?.championCount ?? '—'} | ${g.documented ? `${esc(g.documented.reason)} (${esc(g.documented.source)})` : g.kind === 'extra' ? 'nouvelle au seuil : à ajouter à la liste cible (PR automatique, T14)' : '**non documenté**'} |`);
    }
    out.push('');
  }
  if (r.staleDocumented.length) {
    out.push('Écarts documentés qui ne se produisent plus (à retirer de `documentedGaps`) :', '');
    for (const s of r.staleDocumented) out.push(`- ${esc(s.name)} (${LABEL[s.kind]})`);
    out.push('');
  }
  out.push('## Familles cibles', '', '| Famille | `id` | Skins | Champions | `pinned` | Proposée |', '|---|---|---:|---:|---|---|');
  for (const row of r.rows) {
    const f = row.family;
    out.push(f
      ? `| ${esc(row.name)} | \`${f.id}\` | ${f.skinCount} | ${f.championCount} | ${f.pinned ? 'oui' : ''} | ${f.listed ? '✔' : '✘'} |`
      : `| ${esc(row.name)} | — | — | — | | ✘ absente |`);
  }
  out.push('');
  return out.join('\n');
}
