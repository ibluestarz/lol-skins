// T05 — Validation d'un catalogue : schéma zod, invariants T01 §3, empreinte,
// non-régression contre le catalogue précédent et contre la fixture T01.
// T06 : rareté et familles (bases sans rareté ni famille, compteurs recalculés, seuil).
// Pur : aucune lecture de fichier, aucun réseau.

import { z } from 'zod';
import { BASE_SKIN_NAME, type Catalog, CatalogSchema, FAMILY_THRESHOLD, RARITY_IDS } from '../../src/catalog/schema.ts';
import { catalogHash } from './canonical-json.ts';

/** Baisse maximale tolérée du nombre d'entrées d'un catalogue à l'autre (1 %). */
export const MAX_SHRINK = 0.01;

/** Forme utile de `reports/rules-examples.json` (fixture T01). */
export const RulesFixtureSchema = z.looseObject({
  totals: z.looseObject({
    ddragonVersion: z.string(),
    champions: z.int(),
    entries: z.int(),
    bases: z.int(),
    /** Comptes par rareté hors base (T06 : `rarityId` doit les reproduire). */
    byRarity: z.record(z.string(), z.int()).optional(),
  }),
  details: z.looseObject({
    swain: z.array(z.string()),
    fizz: z.array(z.string()),
    /** Familles connues et proposées selon la référence T01 avec la table T06. */
    families: z.looseObject({ known: z.int(), listed: z.int() }).optional(),
  }),
});
export type RulesFixture = z.infer<typeof RulesFixtureSchema>;

/** Ce qu'il faut d'un catalogue précédent pour comparer (il peut dater d'un schéma antérieur). */
export interface PreviousCatalog {
  version: string;
  champions: readonly { id: number }[];
  skins: readonly { id: number }[];
}

export interface CatalogDiff {
  championsAdded: number[];
  championsRemoved: number[];
  skinsAdded: number[];
  skinsRemoved: number[];
  /** Variation relative du nombre d'entrées (négatif = baisse). */
  skinDelta: number;
}

export interface ValidationResult {
  catalog: Catalog | null;
  errors: string[];
  warnings: string[];
  diff: CatalogDiff | null;
}

export interface ValidateOptions {
  previous?: PreviousCatalog | null;
  fixture?: RulesFixture | null;
  maxShrink?: number;
}

const MAX_LISTED = 20;
const list = (ids: readonly (number | string)[]): string =>
  ids.length > MAX_LISTED ? `${ids.slice(0, MAX_LISTED).join(', ')}… (+${ids.length - MAX_LISTED})` : ids.join(', ');

function duplicates<T>(values: readonly T[]): T[] {
  const seen = new Set<T>();
  const dup = new Set<T>();
  for (const v of values) (seen.has(v) ? dup : seen).add(v);
  return [...dup];
}

const isSortedBy = <T>(xs: readonly T[], key: (x: T) => number): boolean =>
  xs.every((x, i) => i === 0 || key(xs[i - 1] as T) < key(x));

export function diffCatalogs(previous: PreviousCatalog, next: PreviousCatalog): CatalogDiff {
  const prevC = new Set(previous.champions.map((c) => c.id));
  const nextC = new Set(next.champions.map((c) => c.id));
  const prevS = new Set(previous.skins.map((s) => s.id));
  const nextS = new Set(next.skins.map((s) => s.id));
  return {
    championsAdded: [...nextC].filter((id) => !prevC.has(id)),
    championsRemoved: [...prevC].filter((id) => !nextC.has(id)),
    skinsAdded: [...nextS].filter((id) => !prevS.has(id)),
    skinsRemoved: [...prevS].filter((id) => !nextS.has(id)),
    skinDelta: (next.skins.length - previous.skins.length) / previous.skins.length,
  };
}

/** Invariants d'un catalogue déjà conforme au schéma. */
function checkInvariants(c: Catalog, errors: string[], warnings: string[]): void {
  const dupChampions = duplicates(c.champions.map((x) => x.id));
  if (dupChampions.length) errors.push(`championId en double : ${list(dupChampions)}`);
  const dupAliases = duplicates(c.champions.map((x) => x.alias));
  if (dupAliases.length) errors.push(`alias en double : ${list(dupAliases)}`);
  const dupSkins = duplicates(c.skins.map((s) => s.id));
  if (dupSkins.length) errors.push(`skinId en double : ${list(dupSkins)}`);
  const dupNums = duplicates(c.skins.map((s) => `${s.championId}#${s.num}`));
  if (dupNums.length) errors.push(`num en double pour un champion (images ambiguës) : ${list(dupNums)}`);

  if (!isSortedBy(c.champions, (x) => x.id)) errors.push('champions non triés par id croissant');
  if (!isSortedBy(c.skins, (s) => s.id)) errors.push('skins non triés par id croissant');

  const championIds = new Set(c.champions.map((x) => x.id));
  const orphans = c.skins.filter((s) => !championIds.has(s.championId)).map((s) => s.id);
  if (orphans.length) errors.push(`skins rattachés à un champion inconnu : ${list(orphans)}`);

  const flagMismatch = c.skins.filter((s) => s.isBase !== (s.num === 0)).map((s) => s.id);
  if (flagMismatch.length) errors.push(`isBase ≠ (num === 0) : ${list(flagMismatch)}`);
  const badBaseName = c.skins.filter((s) => s.isBase && s.name !== BASE_SKIN_NAME).map((s) => s.id);
  if (badBaseName.length) errors.push(`base non nommée « ${BASE_SKIN_NAME} » : ${list(badBaseName)}`);

  const basesPer = new Map<number, number>();
  for (const s of c.skins) if (s.isBase) basesPer.set(s.championId, (basesPer.get(s.championId) ?? 0) + 1);
  const noBase = c.champions.filter((x) => !basesPer.has(x.id)).map((x) => x.alias);
  if (noBase.length) errors.push(`champions sans base : ${list(noBase)}`);
  const manyBases = [...basesPer].filter(([, n]) => n > 1).map(([id]) => id);
  if (manyBases.length) errors.push(`champions avec plusieurs bases : ${list(manyBases)}`);

  // Relation vérifiée, jamais utilisée pour déduire (T01 §3) : un écart est signalé.
  const relation = c.skins.filter((s) => s.id !== s.championId * 1000 + s.num).map((s) => s.id);
  if (relation.length) warnings.push(`skinId ≠ championId × 1000 + num (à consigner dans reports/gaps.md) : ${list(relation)}`);

  checkFamilies(c, errors);

  if (catalogHash(c) !== c.contentHash) errors.push(`contentHash ${c.contentHash} ne correspond pas au contenu (${catalogHash(c)})`);
}

/** T06 : rareté et familles. Les compteurs sont recalculés, jamais crus sur parole. */
function checkFamilies(c: Catalog, errors: string[]): void {
  const ids = c.families.map((f) => f.id);
  const dupFamilies = duplicates(ids);
  if (dupFamilies.length) errors.push(`famille en double : ${list(dupFamilies)}`);
  if (ids.some((id, i) => i > 0 && (ids[i - 1] as string) >= id)) errors.push('familles non triées par id (point de code)');
  const known = new Set(ids);

  const baseWithData = c.skins.filter((s) => s.isBase && (s.rarityId !== null || s.familyIds.length > 0)).map((s) => s.id);
  if (baseWithData.length) errors.push(`base avec rareté ou famille : ${list(baseWithData)}`);
  const unknown = c.skins.filter((s) => s.familyIds.some((f) => !known.has(f))).map((s) => s.id);
  if (unknown.length) errors.push(`skins rattachés à une famille inconnue : ${list(unknown)}`);
  const unsorted = c.skins.filter((s) => s.familyIds.some((f, i) => i > 0 && (s.familyIds[i - 1] as string) >= f)).map((s) => s.id);
  if (unsorted.length) errors.push(`familyIds non triés ou en double : ${list(unsorted)}`);

  const skinsOf = new Map<string, Set<number>>(ids.map((id) => [id, new Set()]));
  const champsOf = new Map<string, Set<number>>(ids.map((id) => [id, new Set()]));
  for (const s of c.skins) {
    for (const f of s.familyIds) {
      skinsOf.get(f)?.add(s.id);
      champsOf.get(f)?.add(s.championId);
    }
  }
  for (const f of c.families) {
    const skins = skinsOf.get(f.id)?.size ?? 0;
    const champs = champsOf.get(f.id)?.size ?? 0;
    if (f.skinCount !== skins || f.championCount !== champs) errors.push(`famille ${f.id} : ${f.skinCount} skins / ${f.championCount} champions annoncés, ${skins} / ${champs} recalculés`);
    if (f.listed !== (champs >= FAMILY_THRESHOLD || f.pinned)) errors.push(`famille ${f.id} : listed=${f.listed} contraire à la règle (${champs} champions, seuil ${FAMILY_THRESHOLD}, pinned=${f.pinned})`);
  }
}

/** Comparaison au catalogue publié précédent : aucune disparition de champion, baisse d'entrées ≤ maxShrink. */
function checkPrevious(c: Catalog, previous: PreviousCatalog, maxShrink: number, errors: string[], warnings: string[]): CatalogDiff {
  const diff = diffCatalogs(previous, c);
  if (diff.championsRemoved.length) errors.push(`champions disparus depuis ${previous.version} : ${list(diff.championsRemoved)}`);
  if (diff.skinDelta < -maxShrink) {
    errors.push(`baisse de ${(-diff.skinDelta * 100).toFixed(2)} % des entrées depuis ${previous.version} (${previous.skins.length} → ${c.skins.length}, seuil ${(maxShrink * 100).toFixed(0)} %)`);
  }
  if (diff.skinsRemoved.length) warnings.push(`entrées disparues depuis ${previous.version} : ${list(diff.skinsRemoved)}`);
  const [a, b] = [previous.version, c.version].map((v) => v.split('.').map(Number)) as [number[], number[]];
  const older = a.findIndex((n, i) => n !== b[i]);
  if (older >= 0 && (b[older] ?? 0) < (a[older] ?? 0)) warnings.push(`version ${c.version} antérieure au catalogue publié ${previous.version}`);
  return diff;
}

/** Point de départ du ticket (gaps G01) : à version égale, mêmes totaux et mêmes IDs Swain / Fizz que la fixture T01. */
function checkFixture(c: Catalog, fixture: RulesFixture, errors: string[]): void {
  if (fixture.totals.ddragonVersion !== c.version) return;
  const bases = c.skins.filter((s) => s.isBase).length;
  if (c.champions.length !== fixture.totals.champions) errors.push(`fixture T01 : ${fixture.totals.champions} champions attendus, ${c.champions.length} obtenus`);
  if (c.skins.length !== fixture.totals.entries) errors.push(`fixture T01 : ${fixture.totals.entries} entrées attendues, ${c.skins.length} obtenues`);
  if (bases !== fixture.totals.bases) errors.push(`fixture T01 : ${fixture.totals.bases} bases attendues, ${bases} obtenues`);
  for (const [alias, lines] of [['Swain', fixture.details.swain], ['Fizz', fixture.details.fizz]] as const) {
    const champ = c.champions.find((x) => x.alias === alias);
    const want = lines.map((l) => Number(l.split(' ')[0]));
    const got = champ ? c.skins.filter((s) => s.championId === champ.id).map((s) => s.id) : [];
    if (JSON.stringify(got) !== JSON.stringify(want)) errors.push(`fixture T01 : ${alias} attendu [${want.join(', ')}], obtenu [${got.join(', ')}]`);
  }
  const byRarity = fixture.totals.byRarity;
  if (byRarity) {
    for (const r of RARITY_IDS) {
      const got = c.skins.filter((s) => s.rarityId === r).length;
      if (got !== (byRarity[r] ?? 0)) errors.push(`fixture T01 : ${byRarity[r] ?? 0} skins ${r} attendus, ${got} obtenus`);
    }
  }
  const fam = fixture.details.families;
  if (fam) {
    const listed = c.families.filter((f) => f.listed).length;
    if (c.families.length !== fam.known || listed !== fam.listed) errors.push(`fixture T01 : ${fam.known} familles dont ${fam.listed} proposées attendues, ${c.families.length} dont ${listed} obtenues`);
  }
}

export function validateCatalog(input: unknown, opts: ValidateOptions = {}): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const parsed = CatalogSchema.safeParse(input);
  if (!parsed.success) {
    for (const i of parsed.error.issues.slice(0, MAX_LISTED)) errors.push(`schéma : ${i.path.join('.') || '(racine)'} — ${i.message}`);
    if (parsed.error.issues.length > MAX_LISTED) errors.push(`schéma : … ${parsed.error.issues.length - MAX_LISTED} autres écarts`);
    return { catalog: null, errors, warnings, diff: null };
  }
  const c = parsed.data;
  checkInvariants(c, errors, warnings);
  const diff = opts.previous ? checkPrevious(c, opts.previous, opts.maxShrink ?? MAX_SHRINK, errors, warnings) : null;
  if (opts.fixture) checkFixture(c, opts.fixture, errors);
  return { catalog: c, errors, warnings, diff };
}
