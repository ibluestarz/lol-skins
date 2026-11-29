// T05 — Sources brutes → catalogue (docs/catalogue.md, contrat T01 docs/regles.md §2–§3).
//
// Data Dragon est la source du catalogue (T01 D4). CommunityDragon sert à exclure les
// paliers internes (T01 D3, `questSkinInfo.tiers`) et, depuis T06, à la rareté et aux
// familles (scripts/catalog/families.ts), jointes par ID de skin.
// Seuls `data/{locale}/championFull.json` et `champion.json` sont lus, jamais `data/*/mode/` (gaps G06).

import { z } from 'zod';
import {
  BASE_SKIN_NAME,
  CATALOG_SCHEMA_VERSION,
  type Catalog,
  type Champion,
  type ImageKind,
  type Manifest,
  type Overrides,
  type Skin,
} from '../../src/catalog/schema.ts';
import { catalogHash } from './canonical-json.ts';
import { type FamilyMap, type ReconcileReport, checkFamilyMap, computeFamilies } from './families.ts';

// ------------------------------------------------------------ sources brutes
/** `id` en chaîne dans Data Dragon (gaps G04) : converti en entier avant toute jointure. */
const DdIdSchema = z.union([z.string().regex(/^\d+$/), z.int()]).transform(Number).pipe(z.int().min(0));

const DdSkinRawSchema = z.looseObject({
  id: DdIdSchema,
  num: z.int().min(0),
  name: z.string().min(1),
  parentSkin: z.int().optional(),
});
const DdChampionRawSchema = z.looseObject({
  id: z.string().min(1),
  key: z.string().regex(/^\d+$/),
  name: z.string().min(1),
});
export const DdFullSchema = z.looseObject({
  version: z.string(),
  data: z.record(z.string(), DdChampionRawSchema.extend({ skins: z.array(DdSkinRawSchema).min(1) })),
});
export const DdIndexSchema = z.looseObject({
  version: z.string(),
  data: z.record(z.string(), DdChampionRawSchema),
});
export const CdSkinsSchema = z.record(
  z.string(),
  z.looseObject({
    id: z.int(),
    name: z.string(),
    questSkinInfo: z.looseObject({ tiers: z.array(z.looseObject({ id: z.int() })).optional() }).optional(),
  }),
);
export const VersionsSchema = z.array(z.string()).min(1);

export type DdFull = z.infer<typeof DdFullSchema>;
export type DdIndex = z.infer<typeof DdIndexSchema>;
export type CdSkins = z.infer<typeof CdSkinsSchema>;

// ------------------------------------------------------------------- build
export interface BuildInput {
  version: string;
  cdragonPatch: string;
  locale: string;
  full: unknown;
  index: unknown;
  cdSkins: unknown;
  /** CommunityDragon `skinlines.json`, ou `null` si indisponible (repli T06 étape 5). */
  skinlines: unknown;
  familyMap: FamilyMap;
  overrides: Overrides;
}

export interface BuildStats {
  /** Entrées `skins[]` de championFull.json. */
  ddEntries: number;
  chromas: number;
  tiers: { id: number; name: string; of: number }[];
  /** Entrées retenues = bases + skins. */
  retained: number;
  bases: number;
  /** Entrées CommunityDragon absentes de Data Dragon (T01 D4, gaps G06), exclues. */
  cdOnly: number;
}

export interface BuildResult {
  catalog: Catalog;
  stats: BuildStats;
  reconcile: ReconcileReport;
  coverage: Manifest['familiesCoverage'];
  errors: string[];
}

const byId = <T extends { id: number }>(a: T, b: T): number => a.id - b.id;

function zodErrors(label: string, error: z.ZodError): string[] {
  return error.issues.slice(0, 20).map((i) => `${label} : ${i.path.join('.') || '(racine)'} — ${i.message}`);
}

/** Lève une erreur lisible si une source ne respecte pas sa forme attendue. */
function parseSource<T>(label: string, schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success) throw new Error(zodErrors(label, r.error).join('\n'));
  return r.data;
}

export function buildCatalog(input: BuildInput): BuildResult {
  const errors: string[] = [];
  const full = parseSource('championFull.json', DdFullSchema, input.full);
  const index = parseSource('champion.json', DdIndexSchema, input.index);
  const cdSkins = parseSource('CommunityDragon skins.json', CdSkinsSchema, input.cdSkins);

  // Cohérence des deux fichiers Data Dragon : même version, même liste de champions.
  if (full.version !== input.version) errors.push(`championFull.json : version ${full.version}, attendue ${input.version}`);
  if (index.version !== input.version) errors.push(`champion.json : version ${index.version}, attendue ${input.version}`);
  const fullKeys = Object.values(full.data).map((c) => `${c.key}:${c.id}`).sort();
  const indexKeys = Object.values(index.data).map((c) => `${c.key}:${c.id}`).sort();
  if (JSON.stringify(fullKeys) !== JSON.stringify(indexKeys)) {
    const a = new Set(fullKeys);
    const b = new Set(indexKeys);
    errors.push(`championFull.json et champion.json divergent : seulement dans championFull [${fullKeys.filter((k) => !b.has(k)).join(', ')}], seulement dans l'index [${indexKeys.filter((k) => !a.has(k)).join(', ')}]`);
  }

  // Paliers : IDs listés dans questSkinInfo.tiers d'un AUTRE skin (Risen → Immortalized Legend, K/DA ALL OUT Seraphine).
  // T01 D3 révisée le 29/11/2026 : chaque palier a sa propre illustration et devient une entrée.
  const tierOf = new Map<number, number>();
  for (const s of Object.values(cdSkins)) {
    for (const t of s.questSkinInfo?.tiers ?? []) if (t.id !== s.id) tierOf.set(t.id, s.id);
  }

  const champions: Champion[] = [];
  const skins: Omit<Skin, 'rarityId' | 'familyIds'>[] = [];
  const stats: BuildStats = { ddEntries: 0, chromas: 0, tiers: [], retained: 0, bases: 0, cdOnly: 0 };
  const ddIds = new Set<number>();

  for (const c of Object.values(full.data)) {
    const championId = Number(c.key);
    champions.push({ id: championId, alias: c.id, name: c.name });
    for (const s of c.skins) {
      stats.ddEntries++;
      ddIds.add(s.id);
      if (s.parentSkin !== undefined) {
        stats.chromas++;
        continue;
      }
      const of = tierOf.get(s.id);
      if (of !== undefined) stats.tiers.push({ id: s.id, name: s.name, of });
      const isBase = s.num === 0;
      skins.push({ id: s.id, championId, num: s.num, name: isBase ? BASE_SKIN_NAME : s.name, isBase });
    }
  }
  stats.cdOnly = Object.values(cdSkins).filter((s) => !ddIds.has(s.id)).length;

  // Correctifs sourcés (scripts/overrides.json) : jamais déduits, toujours rattachés à un skin retenu.
  const skinById = new Map(skins.map((s) => [s.id, s]));
  const seenOverride = new Set<string>();
  for (const o of input.overrides.imageAlias) {
    const key = `${o.skinId}:${o.kind}`;
    if (seenOverride.has(key)) errors.push(`overrides.json : correctif en double pour ${key}`);
    seenOverride.add(key);
    const skin = skinById.get(o.skinId);
    if (!skin) {
      errors.push(`overrides.json : imageAlias ${key} vise un skin absent du catalogue`);
      continue;
    }
    const kind: ImageKind = o.kind;
    skin.imageAlias = { ...skin.imageAlias, [kind]: o.alias };
  }

  champions.sort(byId);
  skins.sort(byId);
  stats.tiers.sort(byId);
  stats.retained = skins.length;
  stats.bases = skins.filter((s) => s.isBase).length;

  // T06 : rareté et familles, par ID de skin et ID de ligne, jamais par nom.
  errors.push(...checkFamilyMap(input.familyMap));
  // Un palier absent de CommunityDragon (Immortalized Legend Ahri…) hérite de la rareté et des gammes de son palier de
  // départ, comme dans la référence T01.
  const withTiers: Record<string, unknown> = { ...input.cdSkins as Record<string, unknown> };
  for (const [tier, start] of tierOf) {
    const parent = cdSkins[String(start)];
    if (withTiers[String(tier)] === undefined && parent) withTiers[String(tier)] = { ...(input.cdSkins as Record<string, Record<string, unknown>>)[String(start)], id: tier };
  }
  const fam = computeFamilies({
    version: input.version,
    cdragonPatch: input.cdragonPatch,
    skins,
    cdSkins: withTiers,
    skinlines: input.skinlines,
    map: input.familyMap,
  });
  const enriched: Skin[] = skins.map(({ imageAlias, ...s }) => ({
    ...s,
    rarityId: fam.rarityOf.get(s.id) ?? null,
    familyIds: fam.familyIdsOf.get(s.id) ?? [],
    ...(imageAlias ? { imageAlias } : {}),
  }));

  const body = {
    schemaVersion: CATALOG_SCHEMA_VERSION,
    version: input.version,
    cdragonPatch: input.cdragonPatch,
    locale: input.locale,
    champions,
    skins: enriched,
    families: fam.families,
  } as const;
  // Ordre des clés = ordre du fichier publié (l'empreinte, elle, est indépendante de l'ordre).
  const catalog: Catalog = {
    schemaVersion: body.schemaVersion,
    version: body.version,
    cdragonPatch: body.cdragonPatch,
    locale: body.locale,
    contentHash: catalogHash(body),
    champions,
    skins: enriched,
    families: fam.families,
  };
  return { catalog, stats, reconcile: fam.reconcile, coverage: fam.coverage, errors };
}
