// T11 — Migration d'un brouillon stocké vers le catalogue courant. TS pur : ni React, ni DOM.
//
// Chaîne de chargement (T07, notes pour T11) : `parseDraftKey` → `tryCanonicalize` → migrations de schéma
// → nettoyage → `dedupe`. Rien ne lève d'exception : une donnée illisible donne `{ ok: false, issue }` et
// l'appelant la met de côté sans l'effacer (« ne jamais perdre le travail »).
//
// Changement de patch (`catalogVersion`) :
// - les clés disparues du catalogue restent à leur place et s'affichent « Unavailable entry » ;
// - les nouvelles clés arrivent en réserve, puisque la réserve est dérivée (`eligibleFor` − clés classées) ;
// - les choix de skin (`best`) sont gardés tels quels ; un choix disparu retombe sur la base à l'affichage
//   (`resolveCard`) sans être effacé, au cas où le skin reviendrait.

import { z } from 'zod';
import {
  type Catalog,
  type ChampionId,
  DEFAULT_TIERS,
  type Draft,
  DRAFT_SCHEMA_VERSION,
  type DraftData,
  indexCatalog,
  type SkinId,
  type Tier,
  TIER_COLORS,
} from './model.ts';
import { dedupe, TIER_LABEL_MAX } from './ranking.ts';
import { defaultTitle, draftKey, parseDraftKey, type ScopeIssue, tryCanonicalize } from './scope.ts';
import { resolveCard } from './search.ts';

/** Ce qui est stocké pour un brouillon : ses données, sans `mode` ni `scope` (la clé les porte, D8). */
export type StoredDraft = DraftData;

/** Brouillon tel qu'on le lit : seule la forme générale est exigée, le détail est réparé plus bas. */
const LooseTierSchema = z.looseObject({
  id: z.unknown().optional(),
  label: z.unknown().optional(),
  color: z.unknown().optional(),
  items: z.array(z.unknown()),
});

const LooseDraftSchema = z.looseObject({
  schemaVersion: z.int().min(1),
  catalogVersion: z.string().optional(),
  title: z.unknown().optional(),
  tiers: z.array(LooseTierSchema),
  choice: z.record(z.string(), z.unknown()).optional(),
});

type LooseDraft = z.infer<typeof LooseDraftSchema>;

/**
 * Migrations de schéma : `MIGRATIONS[n]` transforme un brouillon de version `n` en version `n + 1`.
 * Vide tant que le format n'a qu'une version. Une version plus récente que l'application (retour en
 * arrière après un déploiement) n'est jamais réécrite : elle est mise de côté.
 */
export const MIGRATIONS: Readonly<Record<number, (draft: LooseDraft) => LooseDraft>> = {};

export type MigrateIssue =
  | { readonly code: 'bad-key'; readonly key: string }
  | { readonly code: 'scope'; readonly key: string; readonly issue: ScopeIssue }
  | { readonly code: 'non-canonical-key'; readonly key: string; readonly canonical: string }
  | { readonly code: 'invalid'; readonly key: string; readonly message: string }
  | { readonly code: 'newer-schema'; readonly key: string; readonly schemaVersion: number };

export interface MigrateReport {
  /** Version du catalogue au moment de la dernière sauvegarde, si elle diffère du catalogue courant. */
  readonly fromCatalog: string | null;
  readonly fromSchema: number;
  /** Clés classées absentes du catalogue courant (« Unavailable entry »). */
  readonly unavailable: number;
  /** Choix de skin dont le skin n'existe plus (affichés sur la base). */
  readonly lostChoices: number;
  /** Occurrences en double ou clés illisibles retirées. */
  readonly repaired: number;
  /** Nombre de cartes classées après migration. */
  readonly ranked: number;
  /** Le brouillon migré diffère-t-il de ce qui est stocké (à réécrire) ? */
  readonly changed: boolean;
}

export type MigrateResult =
  | { readonly ok: true; readonly draft: Draft; readonly report: MigrateReport }
  | { readonly ok: false; readonly issue: MigrateIssue };

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const TIER_ID = /^[A-Za-z0-9_-]{1,32}$/;
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

function cleanLabel(raw: unknown, fallback: string): string {
  const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!text) return fallback;
  return Array.from(graphemes.segment(text), (s) => s.segment).slice(0, TIER_LABEL_MAX).join('');
}

/** Rangs réparés : id valide, libellé non vide, couleur `#RRGGBB`, clés entières du bon espace (§3). */
function cleanTiers(raw: LooseDraft['tiers'], best: boolean): { tiers: Tier[]; dropped: number } {
  let dropped = 0;
  const fits = (k: unknown): k is number =>
    typeof k === 'number' && Number.isSafeInteger(k) && (best ? k > 0 && k < 1000 : k >= 1000);
  const tiers = raw.map((t, i): Tier => {
    const items = t.items.filter(fits);
    dropped += t.items.length - items.length;
    const fallback = DEFAULT_TIERS[i]?.label ?? `Tier ${i + 1}`;
    return {
      id: typeof t.id === 'string' && TIER_ID.test(t.id) ? t.id : `t${i + 1}`,
      label: cleanLabel(t.label, fallback),
      color: typeof t.color === 'string' && HEX_COLOR.test(t.color) ? t.color.toUpperCase() : (TIER_COLORS[i % TIER_COLORS.length] as string),
      items,
    };
  });
  return { tiers, dropped };
}

function cleanChoice(raw: LooseDraft['choice'], best: boolean): { choice: Partial<Record<ChampionId, SkinId>>; dropped: number } {
  const entries = Object.entries(raw ?? {});
  if (!best) return { choice: {}, dropped: entries.length };
  const choice: Partial<Record<ChampionId, SkinId>> = {};
  let dropped = 0;
  for (const [id, skin] of entries) {
    const champion = Number(id);
    const ok = /^[1-9]\d{0,2}$/.test(id) && typeof skin === 'number' && Number.isSafeInteger(skin) && skin >= 1000;
    if (ok) choice[champion] = skin;
    else dropped++;
  }
  return { choice, dropped };
}

/** Comparaison structurelle de deux brouillons (pour savoir s'il faut réécrire). */
function sameStored(a: StoredDraft, b: unknown): boolean {
  return JSON.stringify(toStored(a)) === JSON.stringify(b);
}

/** Données à stocker d'un brouillon : tout sauf `mode` et `scope`, dans un ordre de propriétés stable. */
export function toStored(draft: DraftData): StoredDraft {
  return {
    schemaVersion: draft.schemaVersion,
    catalogVersion: draft.catalogVersion,
    title: draft.title,
    tiers: draft.tiers.map((t) => ({ id: t.id, label: t.label, color: t.color, items: [...t.items] })),
    choice: { ...draft.choice },
  };
}

/**
 * Brouillon stocké sous `key` → brouillon du catalogue courant. Ne lève jamais d'exception.
 * Une clé non canonique (écrite par une version antérieure des règles) est refusée plutôt que fusionnée :
 * l'appelant la garde de côté, aucun brouillon existant n'est écrasé.
 */
export function migrateDraft(key: string, stored: unknown, catalog: Catalog): MigrateResult {
  const parsed = parseDraftKey(key);
  if (!parsed) return { ok: false, issue: { code: 'bad-key', key } };
  const scope = tryCanonicalize(catalog, parsed.mode, parsed.scope);
  if (!scope.ok) return { ok: false, issue: { code: 'scope', key, issue: scope.issue } };
  const canonical = draftKey(scope.value);
  if (canonical !== key) return { ok: false, issue: { code: 'non-canonical-key', key, canonical } };

  const loose = LooseDraftSchema.safeParse(stored);
  if (!loose.success) return { ok: false, issue: { code: 'invalid', key, message: z.prettifyError(loose.error) } };
  let data = loose.data;
  const fromSchema = data.schemaVersion;
  if (fromSchema > DRAFT_SCHEMA_VERSION) return { ok: false, issue: { code: 'newer-schema', key, schemaVersion: fromSchema } };
  for (let v = fromSchema; v < DRAFT_SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) return { ok: false, issue: { code: 'invalid', key, message: `no migration from schema ${v}` } };
    data = step(data);
  }

  const sel = scope.value;
  const best = sel.mode === 'best';
  const { tiers, dropped: droppedKeys } = cleanTiers(data.tiers, best);
  const { choice, dropped: droppedChoices } = cleanChoice(data.choice, best);
  const title = typeof data.title === 'string' && data.title.trim() ? data.title : defaultTitle(catalog, sel);
  const draft0: Draft = { ...sel, schemaVersion: DRAFT_SCHEMA_VERSION, catalogVersion: catalog.version, title, tiers, choice };
  const { draft, duplicates, renamedTiers } = dedupe(draft0);

  const index = indexCatalog(catalog);
  const ranked = draft.tiers.reduce((n, t) => n + t.items.length, 0);
  let unavailable = 0;
  for (const t of draft.tiers) for (const k of t.items) if (!resolveCard(catalog, draft, k).available) unavailable++;
  const lostChoices = Object.entries(draft.choice).filter(([id, skin]) => index.skins.get(skin as SkinId)?.championId !== Number(id)).length;

  return {
    ok: true,
    draft,
    report: {
      fromCatalog: data.catalogVersion !== undefined && data.catalogVersion !== catalog.version ? data.catalogVersion : null,
      fromSchema,
      unavailable,
      lostChoices,
      repaired: droppedKeys + droppedChoices + duplicates.length + renamedTiers.length,
      ranked,
      changed: !sameStored(draft, stored),
    },
  };
}

/** Nombre de cartes classées d'un brouillon stocké, sans catalogue (badge « Draft: N ranked » de l'accueil). */
export function storedRankedCount(stored: unknown): number {
  const loose = LooseDraftSchema.safeParse(stored);
  if (!loose.success) return 0;
  return new Set(loose.data.tiers.flatMap((t) => t.items.filter((k) => typeof k === 'number'))).size;
}
