// T06 — Familles et raretés (docs/familles-cibles.md, docs/catalogue.md §7).
//
// Pur : aucune lecture de fichier, aucun réseau. Les familles sont rattachées par ID de
// ligne CommunityDragon (`skins.json` → `skinLines`), jamais par nom. `skinlines.json`
// ne sert qu'à vérifier les noms et à repérer les lignes de la table qui ont disparu.
// Rien n'est jamais deviné : une ligne inconnue ou une rareté inconnue va au rapport.

import { z } from 'zod';
import {
  CdragonPatchSchema,
  FAMILY_THRESHOLD,
  type Family,
  FamilyIdSchema,
  type Manifest,
  NameSchema,
  RARITIES,
  type RarityId,
} from '../../src/catalog/schema.ts';

// ------------------------------------------------------------ table canonique
const LineIdSchema = z.int().min(0);

export const FAMILY_FLAGS = ['isLegacy'] as const;

const FamilyEntrySchema = z
  .strictObject({
    id: FamilyIdSchema,
    name: NameSchema,
    /** IDs de lignes CommunityDragon réunies dans la famille. */
    lines: z.array(LineIdSchema).min(1).optional(),
    /** Famille définie par un champ de skins.json plutôt que par des lignes. */
    flag: z.enum(FAMILY_FLAGS).optional(),
    pinned: z.boolean().optional(),
    /** Justification d'un regroupement, d'un renommage ou d'un `pinned`. */
    note: z.string().min(1).optional(),
  })
  .refine((f) => (f.lines === undefined) !== (f.flag === undefined), 'une famille a soit `lines`, soit `flag`');

/** `scripts/family-map.json`. */
export const FamilyMapSchema = z.strictObject({
  $comment: z.string().optional(),
  /** Date de la dernière validation de la table contre les sources (AAAA-MM-JJ). */
  validatedAt: z.iso.date(),
  /** Patch CommunityDragon de cette validation. */
  cdragonPatch: CdragonPatchSchema,
  families: z.array(FamilyEntrySchema).min(1),
  /** Lignes connues volontairement rattachées à aucune famille, avec leur raison. */
  ignoredLines: z.array(z.strictObject({ id: LineIdSchema, reason: z.string().min(1) })),
});
export type FamilyMap = z.infer<typeof FamilyMapSchema>;
export type FamilyEntry = FamilyMap['families'][number];

/** Cohérence de la table : identifiants uniques et triés, chaque ligne à un seul endroit. */
export function checkFamilyMap(map: FamilyMap): string[] {
  const errors: string[] = [];
  const ids = map.families.map((f) => f.id);
  const seenId = new Set<string>();
  for (const id of ids) {
    if (seenId.has(id)) errors.push(`family-map.json : famille ${id} en double`);
    seenId.add(id);
  }
  if (ids.some((id, i) => i > 0 && (ids[i - 1] as string) >= id)) errors.push('family-map.json : familles non triées par id (point de code)');
  const owner = new Map<number, string>();
  for (const f of map.families) {
    for (const l of f.lines ?? []) {
      const prev = owner.get(l);
      if (prev !== undefined) errors.push(`family-map.json : ligne ${l} dans ${prev} et ${f.id}`);
      owner.set(l, f.id);
    }
  }
  const flags = map.families.filter((f) => f.flag).map((f) => f.flag as string);
  if (new Set(flags).size !== flags.length) errors.push('family-map.json : un même champ définit deux familles');
  const ignored = new Set<number>();
  for (const i of map.ignoredLines) {
    if (ignored.has(i.id)) errors.push(`family-map.json : ligne ignorée ${i.id} en double`);
    ignored.add(i.id);
    const f = owner.get(i.id);
    if (f !== undefined) errors.push(`family-map.json : ligne ${i.id} à la fois ignorée et dans ${f}`);
  }
  return errors;
}

// ------------------------------------------------------------ sources brutes
/** Entier, ou chaîne d'entier (normalisation des IDs). */
const IntLikeSchema = z.union([z.int(), z.string().regex(/^\d+$/)]).transform(Number).pipe(z.int().min(0));

/** Champs de CommunityDragon `skins.json` lus ici. `skinLines: null` vaut `[]`. */
export const CdSkinFamilySchema = z.looseObject({
  id: IntLikeSchema,
  rarity: z.string().optional(),
  isLegacy: z.boolean().optional(),
  skinLines: z
    .array(z.looseObject({ id: IntLikeSchema }))
    .nullable()
    .optional(),
});
export type CdSkinFamily = z.infer<typeof CdSkinFamilySchema>;

/** CommunityDragon `skinlines.json`. */
export const CdSkinlinesSchema = z.array(
  z.looseObject({ id: IntLikeSchema, name: z.string().transform((s) => s.trim()) }),
);
export type CdSkinlines = z.infer<typeof CdSkinlinesSchema>;

// ------------------------------------------------------------ calcul
export interface FamilySkinInput {
  id: number;
  championId: number;
  name: string;
  isBase: boolean;
}

export interface ReconcileReport {
  generatedBy: 'scripts/sync-catalog.ts';
  version: string;
  cdragonPatch: string;
  map: { validatedAt: string; cdragonPatch: string };
  namesVerified: boolean;
  totals: {
    nonBaseSkins: number;
    /** Skins hors base dont `skinLines` est `null` ou absent. */
    withoutLines: number;
    mappedSkins: number;
    families: number;
    listed: number;
    pinned: number;
    byRarity: Record<RarityId, number>;
    rarityNull: number;
  };
  /** Lignes présentes sur des skins mais absentes de la table : rattachées à aucune famille. */
  unknownLines: { lineId: number; name: string | null; skins: number[] }[];
  /** Skins du catalogue absents de CommunityDragon : rareté et familles inconnues. */
  missingFromCd: { skinId: number; name: string }[];
  unknownRarities: { skinId: number; name: string; value: string | null }[];
  /** Lignes de la table absentes de skinlines.json (renommage ou retrait à vérifier). */
  staleMapLines: { lineId: number; familyId: string }[];
  /** Familles à une ligne dont le nom diffère de skinlines.json sans `note`. */
  nameDiffs: { familyId: string; mapName: string; cdName: string }[];
  /** Lignes de skinlines.json qui ne figurent nulle part dans la table. */
  unmappedKnownLines: { lineId: number; name: string }[];
  ignoredLines: { lineId: number; reason: string; skins: number }[];
  /** Skins dans plusieurs familles (comptés une fois dans chacune). */
  multiFamilySkins: { skinId: number; name: string; familyIds: string[] }[];
  /** Familles sans aucun skin du catalogue au patch figé. */
  emptyFamilies: string[];
}

export interface FamiliesResult {
  rarityOf: Map<number, RarityId | null>;
  familyIdsOf: Map<number, string[]>;
  families: Family[];
  reconcile: ReconcileReport;
  coverage: Manifest['familiesCoverage'];
}

export interface FamiliesInput {
  version: string;
  cdragonPatch: string;
  skins: readonly FamilySkinInput[];
  /** CommunityDragon `skins.json`, indexé par ID (chaîne). */
  cdSkins: Record<string, unknown>;
  /** CommunityDragon `skinlines.json`, ou `null` si la source est indisponible (repli). */
  skinlines: unknown;
  map: FamilyMap;
}

const RARITY_BY_SOURCE = new Map<string, RarityId>(RARITIES.map((r) => [r.source, r.id]));
const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function computeFamilies(input: FamiliesInput): FamiliesResult {
  const { map } = input;
  const cdById = new Map<number, CdSkinFamily>();
  for (const raw of Object.values(input.cdSkins)) {
    const r = CdSkinFamilySchema.safeParse(raw);
    if (r.success) cdById.set(r.data.id, r.data);
  }
  const lines = input.skinlines === null ? null : CdSkinlinesSchema.parse(input.skinlines);
  const lineName = new Map((lines ?? []).map((l) => [l.id, l.name]));

  const familyOfLine = new Map<number, string>();
  for (const f of map.families) for (const l of f.lines ?? []) familyOfLine.set(l, f.id);
  const ignored = new Map(map.ignoredLines.map((i) => [i.id, i.reason]));
  const flagFamilies = map.families.filter((f) => f.flag !== undefined);

  const rarityOf = new Map<number, RarityId | null>();
  const familyIdsOf = new Map<number, string[]>();
  const members = new Map<string, Set<number>>(map.families.map((f) => [f.id, new Set<number>()]));
  const champions = new Map<string, Set<number>>(map.families.map((f) => [f.id, new Set<number>()]));
  const unknownLines = new Map<number, number[]>();
  const ignoredCount = new Map<number, number>();
  const byRarity = Object.fromEntries(RARITIES.map((r) => [r.id, 0])) as Record<RarityId, number>;
  const report: Pick<ReconcileReport, 'missingFromCd' | 'unknownRarities' | 'multiFamilySkins'> = {
    missingFromCd: [],
    unknownRarities: [],
    multiFamilySkins: [],
  };
  let nonBase = 0;
  let withoutLines = 0;
  let mapped = 0;
  let rarityNull = 0;

  for (const s of input.skins) {
    if (s.isBase) {
      // Une base n'a ni rareté ni famille (T01 §4, D9).
      rarityOf.set(s.id, null);
      familyIdsOf.set(s.id, []);
      continue;
    }
    nonBase++;
    const cd = cdById.get(s.id);
    if (!cd) {
      report.missingFromCd.push({ skinId: s.id, name: s.name });
      rarityOf.set(s.id, null);
      familyIdsOf.set(s.id, []);
      rarityNull++;
      continue;
    }
    const rarity = cd.rarity === undefined ? undefined : RARITY_BY_SOURCE.get(cd.rarity);
    if (rarity === undefined) {
      report.unknownRarities.push({ skinId: s.id, name: s.name, value: cd.rarity ?? null });
      rarityNull++;
    } else byRarity[rarity]++;
    rarityOf.set(s.id, rarity ?? null);

    const lineIds = [...new Set((cd.skinLines ?? []).map((l) => l.id))];
    if (!lineIds.length) withoutLines++;
    const fams = new Set<string>();
    let allKnown = true;
    for (const l of lineIds) {
      const f = familyOfLine.get(l);
      if (f !== undefined) fams.add(f);
      else if (ignored.has(l)) ignoredCount.set(l, (ignoredCount.get(l) ?? 0) + 1);
      else {
        allKnown = false;
        unknownLines.set(l, [...(unknownLines.get(l) ?? []), s.id]);
      }
    }
    if (allKnown) mapped++;
    for (const f of flagFamilies) if (f.flag === 'isLegacy' && cd.isLegacy === true) fams.add(f.id);
    const familyIds = [...fams].sort(byCodePoint);
    familyIdsOf.set(s.id, familyIds);
    for (const f of familyIds) {
      members.get(f)?.add(s.id);
      champions.get(f)?.add(s.championId);
    }
    if (familyIds.length > 1) report.multiFamilySkins.push({ skinId: s.id, name: s.name, familyIds });
  }

  const families: Family[] = map.families
    .map((f): Family => {
      const championCount = champions.get(f.id)?.size ?? 0;
      const pinned = f.pinned === true;
      return {
        id: f.id,
        name: f.name,
        skinCount: members.get(f.id)?.size ?? 0,
        championCount,
        pinned,
        listed: championCount >= FAMILY_THRESHOLD || pinned,
      };
    })
    .sort((a, b) => byCodePoint(a.id, b.id));

  const staleMapLines: ReconcileReport['staleMapLines'] = [];
  const nameDiffs: ReconcileReport['nameDiffs'] = [];
  const unmappedKnownLines: ReconcileReport['unmappedKnownLines'] = [];
  if (lines) {
    for (const f of map.families) {
      for (const l of f.lines ?? []) if (!lineName.has(l)) staleMapLines.push({ lineId: l, familyId: f.id });
      const only = f.lines?.length === 1 ? f.lines[0] : undefined;
      const cdName = only === undefined ? undefined : lineName.get(only);
      if (cdName !== undefined && cdName !== f.name && f.note === undefined) nameDiffs.push({ familyId: f.id, mapName: f.name, cdName });
    }
    for (const l of lines) if (!familyOfLine.has(l.id) && !ignored.has(l.id)) unmappedKnownLines.push({ lineId: l.id, name: l.name });
  }

  const unknownLineIds = [...unknownLines.keys()].sort((a, b) => a - b);
  const coverage: Manifest['familiesCoverage'] = {
    mapValidatedAt: map.validatedAt,
    mapPatch: map.cdragonPatch,
    namesVerified: lines !== null,
    nonBaseSkins: nonBase,
    mappedSkins: mapped,
    coverage: nonBase ? Math.round((mapped / nonBase) * 10_000) / 10_000 : 1,
    unknownLines: unknownLineIds,
  };

  const reconcile: ReconcileReport = {
    generatedBy: 'scripts/sync-catalog.ts',
    version: input.version,
    cdragonPatch: input.cdragonPatch,
    map: { validatedAt: map.validatedAt, cdragonPatch: map.cdragonPatch },
    namesVerified: lines !== null,
    totals: {
      nonBaseSkins: nonBase,
      withoutLines,
      mappedSkins: mapped,
      families: families.length,
      listed: families.filter((f) => f.listed).length,
      pinned: families.filter((f) => f.pinned).length,
      byRarity,
      rarityNull,
    },
    unknownLines: unknownLineIds.map((lineId) => ({ lineId, name: lineName.get(lineId) ?? null, skins: unknownLines.get(lineId) ?? [] })),
    missingFromCd: report.missingFromCd,
    unknownRarities: report.unknownRarities,
    staleMapLines,
    nameDiffs,
    unmappedKnownLines,
    ignoredLines: map.ignoredLines.map((i) => ({ lineId: i.id, reason: i.reason, skins: ignoredCount.get(i.id) ?? 0 })),
    multiFamilySkins: report.multiFamilySkins,
    emptyFamilies: families.filter((f) => f.skinCount === 0).map((f) => f.id),
  };

  return { rarityOf, familyIdsOf, families, reconcile, coverage };
}

/** Écarts du rapport qui demandent une action (avertissements de la synchro, jamais bloquants pour les skins). */
export function reconcileWarnings(r: ReconcileReport): string[] {
  const w: string[] = [];
  if (!r.namesVerified) w.push(`skinlines.json indisponible : noms des familles repris de family-map.json (validée le ${r.map.validatedAt} sur ${r.map.cdragonPatch}), non revérifiés`);
  for (const u of r.unknownLines) w.push(`ligne CommunityDragon inconnue ${u.lineId}${u.name ? ` « ${u.name} »` : ''} (${u.skins.length} skins) : rattachée à aucune famille, l’ajouter à scripts/family-map.json par PR`);
  for (const m of r.missingFromCd) w.push(`skin ${m.skinId} ${m.name} absent de CommunityDragon : rareté et familles inconnues`);
  for (const u of r.unknownRarities) w.push(`rareté inconnue « ${u.value ?? '(absente)'} » pour ${u.skinId} ${u.name} : rarityId null`);
  for (const s of r.staleMapLines) w.push(`ligne ${s.lineId} de ${s.familyId} absente de skinlines.json`);
  for (const n of r.nameDiffs) w.push(`famille ${n.familyId} : nom « ${n.mapName} » ≠ skinlines.json « ${n.cdName} » (ajouter une note ou corriger)`);
  for (const u of r.unmappedKnownLines) w.push(`ligne ${u.lineId} « ${u.name} » de skinlines.json absente de family-map.json`);
  return w;
}
