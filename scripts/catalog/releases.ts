// T19 — Dates de sortie (docs/catalogue.md §10), sources officielles Riot seulement :
// - skins : la phrase « The following skins will be released in this patch » des notes de patch. Précision : le patch.
//   Rattachement au catalogue par égalité exacte du nom normalisé, jamais par ressemblance ;
// - champions (donc skins de base) : le champ `release-date` de Riot Universe. Précision : le jour.
// Une date d'import, un ID ou une position dans le catalogue ne servent jamais de date.

import { z } from 'zod';
import { COLLECTIBLES_SCHEMA_VERSION, type ReleasesFile } from '../../src/catalog/collectibles.ts';
import { riotPatchName } from '../../src/catalog/patchName.ts';
import type { Catalog } from '../../src/catalog/schema.ts';

export const UNIVERSE_URL = 'https://universe-meeps.leagueoflegends.com/v1/en_us/champion-browse/index.json';
export const NOTES_BASE = 'https://www.leagueoflegends.com/en-us/news/game-updates/';
export const SKIN_RELEASES_PATH = 'data/skin-releases.json';

/** `data/skin-releases.json` : relevé versionné, une entrée par note de patch. */
export const SkinReleasesSchema = z.strictObject({
  $comment: z.string(),
  patches: z.array(z.strictObject({
    patch: z.string().regex(/^\d+\.(?:S\d\.)?\d+$/),
    date: z.iso.date(),
    url: z.url(),
    /** Noms tels que Riot les écrit dans la liste des sorties (source du rattachement). */
    names: z.array(z.string().min(1)),
  })),
});
export type SkinReleases = z.infer<typeof SkinReleasesSchema>;
export type PatchNote = SkinReleases['patches'][number];

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', rsquo: '’', lsquo: '‘', eacute: 'é' };
const decode = (s: string): string =>
  s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec: string | undefined, hex: string | undefined, name: string | undefined) =>
    dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : (ENTITIES[name ?? ''] ?? all));

/** Nom comparable : accents, casse et ponctuation ignorés (« K’Sante » = « K'Sante »). */
export const releaseName = (s: string): string => s.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

const START = /following skins? (?:will be|are|is) (?:being )?released/i;
const STOP = /chromas|related articles|back to top|bugfix|^(?:champions|items|aram|mythic shop|behavioral|upcoming)/i;

/** Date de publication et noms annoncés. `null` si la page n'a ni date ni phrase de sortie. */
export function parsePatchNotes(html: string): { date: string; names: string[] } | null {
  const date = /"(?:publishedAt|publishDate|datePublished|article:published_time)"\s*:?\s*(?:content=)?"(20\d\d-\d\d-\d\d)/.exec(html)?.[1];
  const lines = decode(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<\/?(?:p|div|li|h\d|br|a|ul|section|img|header)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  let on = false;
  let seen = false;
  const names: string[] = [];
  for (const line of lines) {
    if (START.test(line)) {
      on = true;
      seen = true;
      continue;
    }
    if (on && STOP.test(line)) on = false;
    if (on && line.length < 90) names.push(line);
  }
  return date && seen ? { date, names: [...new Set(names)] } : null;
}

/**
 * Nom du patch dans les notes Riot : « 16.23 » côté données s'appelle « 26.23 » depuis 2025 (15.x → 25.x). Adresses
 * possibles de la note, la forme actuelle d'abord.
 */
export function patchNoteOf(cdragonPatch: string): { patch: string; urls: string[] } {
  const [major = 0, minor = 0] = cdragonPatch.split('.').map(Number);
  const year = major >= 15 ? major + 10 : major;
  const slug = `patch-${year}-${minor}-notes`;
  return { patch: riotPatchName(cdragonPatch), urls: [`${NOTES_BASE}league-of-legends-${slug}/`, `${NOTES_BASE}${slug}/`] };
}

const UniverseSchema = z.looseObject({
  champions: z.array(z.looseObject({ slug: z.string(), name: z.string(), 'release-date': z.string().optional() })).min(1),
});

export interface ReleasesBuild {
  readonly file: ReleasesFile;
  readonly skins: number;
  readonly champions: number;
  /** Skins annoncés par deux notes différentes : laissés sans date. */
  readonly conflicting: readonly number[];
}

/** Relevés + Universe → dates publiées. `universe` absent : les dates de champion précédentes sont gardées. */
export function buildReleases(catalog: Catalog, notes: SkinReleases, universe: unknown, previous: ReleasesFile | null): ReleasesBuild {
  const byName = new Map<string, number | null>();
  for (const s of catalog.skins) {
    if (s.isBase) continue;
    const n = releaseName(s.name);
    byName.set(n, byName.has(n) ? null : s.id); // deux skins de même nom : jamais tranché
  }
  const patchesOf = new Map<number, Set<string>>();
  const resolved = notes.patches.map((note) => {
    const ids = new Set<number>();
    for (const line of note.names) {
      const whole = byName.get(releaseName(line));
      // « T1 Galio, T1 Xin Zhao & T1 Yunara » : accepté seulement si chaque partie est un nom exact du catalogue.
      const parts = whole ? [whole] : line.split(/\s*(?:,|&|\/|\band\b)\s*/).filter(Boolean).map((p) => byName.get(releaseName(p)) ?? null);
      if (parts.every((id) => id !== null)) for (const id of parts) ids.add(id);
    }
    for (const id of ids) patchesOf.set(id, (patchesOf.get(id) ?? new Set()).add(note.patch));
    return { note, ids };
  });
  const conflicting = [...patchesOf].filter(([, p]) => p.size > 1).map(([id]) => id).sort((a, b) => a - b);
  const bad = new Set(conflicting);
  const patches = resolved
    .map(({ note, ids }) => ({ patch: note.patch, date: note.date, skins: [...ids].filter((id) => !bad.has(id)).sort((a, b) => a - b) }))
    .filter((p) => p.skins.length)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const champions: Record<string, string> = {};
  const known = universe === null ? null : UniverseSchema.parse(universe).champions;
  const dates = new Map<string, string>();
  for (const c of known ?? []) {
    const day = /^\d{4}-\d\d-\d\d/.exec(c['release-date'] ?? '')?.[0];
    if (!day) continue;
    dates.set(releaseName(c.slug), day);
    if (!dates.has(releaseName(c.name))) dates.set(releaseName(c.name), day);
  }
  for (const c of catalog.champions) {
    const day = known ? (dates.get(releaseName(c.alias)) ?? dates.get(releaseName(c.name))) : previous?.champions[String(c.id)];
    if (day) champions[String(c.id)] = day;
  }
  return {
    file: { schemaVersion: COLLECTIBLES_SCHEMA_VERSION, patches, champions },
    skins: patches.reduce((n, p) => n + p.skins.length, 0),
    champions: Object.keys(champions).length,
    conflicting,
  };
}
