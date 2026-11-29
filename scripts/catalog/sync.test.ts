import { readFileSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogSchema, catalogFilePath, ManifestSchema } from '../../src/catalog/schema.ts';
import { CURRENT_PATH, REJECTED_PATH, TARGET_FAMILIES_PATH, catalogFile, readPublished, validatePublished } from './published.ts';
import { scenarioTransform } from './scenarios.ts';
import { DDRAGON, sourceUrls, syncCatalog } from './sync.ts';
import { validateCatalog } from './validate.ts';
import { FIZZ_IDS, REPO_ROOT, SWAIN_IDS, fakeNet, fixture, routes, tempRoot } from './test-helpers.ts';

const noSleep = (): Promise<void> => Promise.resolve();
const fixedNow = () => new Date('2026-11-27T12:00:00.000Z');

async function run(root: string, json: Record<string, unknown>, extra: Partial<Parameters<typeof syncCatalog>[0]> = {}, images?: (url: string) => number) {
  const net = fakeNet(json, images);
  const result = await syncCatalog({ root, fetch: net.fetch, now: fixedNow, net: { sleep: noSleep }, ...extra });
  return { ...result, calls: net.calls };
}
const read = (root: string, path: string): Promise<string> => readFile(join(root, path), 'utf8');

describe('syncCatalog', () => {
  it('publie le catalogue, le manifeste et le rapport', async () => {
    const root = await tempRoot();
    const r = await run(root, routes(fixture()));
    expect(r.report.errors).toEqual([]);
    expect(r.status).toBe('published');

    const manifest = ManifestSchema.parse(JSON.parse(await read(root, CURRENT_PATH)));
    const catalog = CatalogSchema.parse(JSON.parse(await read(root, catalogFile('16.23.1'))));
    expect(manifest).toMatchObject({ version: '16.23.1', cdragonPatch: '16.23', locale: 'en_US', syncedAt: '2026-11-27T12:00:00.000Z', previous: null });
    expect(manifest.contentHash).toBe(catalog.contentHash);
    // T12 : l'application charge la copie à empreinte (immutable), identique à la copie canonique.
    expect(manifest.path).toBe(catalogFilePath(catalog.contentHash));
    expect(await read(root, `public${manifest.path}`)).toBe(await read(root, catalogFile('16.23.1')));
    expect(manifest.totals).toEqual({ champions: 4, skins: 52, bases: 4, lines: catalog.families.filter((f) => f.listed).length });
    expect(catalog.skins.filter((s) => s.championId === 50).map((s) => s.id)).toEqual(SWAIN_IDS);
    expect(catalog.skins.filter((s) => s.championId === 105).map((s) => s.id)).toEqual(FIZZ_IDS);

    const report = JSON.parse(await read(root, 'reports/sync-16.23.1.json')) as typeof r.report;
    expect(report).toMatchObject({ status: 'published', version: '16.23.1', images: { checked: 111, ok: 104, overridden: 7, failed: 0, staleOverrides: [] } });
    // T14 : la validation et la comparaison au publié précèdent les images.
    expect(Object.keys(report.durationsMs)).toEqual(['resolve', 'fetch', 'build', 'validate', 'images', 'write', 'total']);
    expect((await readPublished(root)).state).toBe('ok');
    expect((await validatePublished(root)).errors).toEqual([]);
  });

  it('fige versions[0] par défaut, et une version explicite sinon', async () => {
    const data = fixture();
    const root = await tempRoot();
    const r = await run(root, routes(data));
    expect(r.calls.some((c) => c.url === sourceUrls('16.23.1', 'en_US').championFull)).toBe(true);
    const missing = await run(await tempRoot(), routes(data), { version: '16.24.1' });
    expect(missing.status).toBe('failed');
    expect(missing.report.errors.join()).toMatch(/16\.24\.1 absente de versions\.json/);
  });

  it('ne lit jamais data/*/mode/ ni CommunityDragon « latest » (gaps G06, G09)', async () => {
    const r = await run(await tempRoot(), routes(fixture()));
    expect(r.calls.some((c) => c.url.includes('/mode/') || c.url.includes('/latest/'))).toBe(false);
    expect(r.calls.filter((c) => c.method === 'GET').map((c) => c.url).sort()).toEqual([
      `${DDRAGON}/api/versions.json`, ...Object.values(sourceUrls('16.23.1', 'en_US')),
    ].sort());
  });

  it('une seconde passe identique ne réécrit rien', async () => {
    const root = await tempRoot();
    await run(root, routes(fixture()));
    const before = [await read(root, CURRENT_PATH), await read(root, catalogFile('16.23.1'))];
    const again = await run(root, routes(fixture()), { now: () => new Date('2026-11-28T00:00:00.000Z') });
    expect(again.status).toBe('unchanged');
    expect([await read(root, CURRENT_PATH), await read(root, catalogFile('16.23.1'))]).toEqual(before);
  });

  it('scénario 3 : une baisse de plus de 1 % échoue et current.json ne change pas', async () => {
    const root = await tempRoot();
    await run(root, routes(fixture()));
    const before = [await read(root, CURRENT_PATH), await read(root, catalogFile('16.23.1'))];
    const data = fixture();
    const fizz = data.full.data.Fizz as (typeof data.full.data)[string];
    fizz.skins = fizz.skins.filter((s) => !['105025', '105026', '105035'].includes(s.id)); // 3 sur 52 = 5,77 %
    const r = await run(root, routes(data));
    expect(r.status).toBe('failed');
    expect(r.report.errors.join('\n')).toMatch(/baisse de 5\.77 %/);
    expect([await read(root, CURRENT_PATH), await read(root, catalogFile('16.23.1'))]).toEqual(before);
    expect((await readdir(join(root, 'public/catalog/16.23.1'))).filter((f) => f.includes('.tmp'))).toEqual([]);
  });

  it('une image absente sans correctif sourcé fait échouer la synchro, sans rien publier', async () => {
    const root = await tempRoot({ imageAlias: [] });
    const r = await run(root, routes(fixture()));
    expect(r.status).toBe('failed');
    expect(r.report.images?.failed).toBe(7);
    expect(r.report.errors[0]).toMatch(/image 9009 loading → 403 .*Fiddlesticks_9\.jpg.*G11/);
    expect((await readPublished(root)).state).toBe('none');
  });

  it('signale un correctif devenu inutile', async () => {
    const r = await run(await tempRoot(), routes(fixture()), {}, () => 200);
    expect(r.status).toBe('published');
    expect(r.report.images?.staleOverrides).toHaveLength(7);
    expect(r.report.warnings[0]).toMatch(/correctif 9009:loading devenu inutile/);
  });

  it('un nouveau patch avec un skin de plus est publié, et garde le précédent pour le retour arrière', async () => {
    const root = await tempRoot();
    const first = await run(root, routes(fixture()));
    const data = fixture();
    data.versions.unshift('16.24.1');
    data.full.version = '16.24.1';
    data.index.version = '16.24.1';
    (data.full.data.Swain as (typeof data.full.data)[string]).skins.push({ id: '50050', num: 50, name: 'New Swain' });
    const r = await run(root, routes(data, '16.24.1'));
    expect(r.status).toBe('published');
    expect(r.report.diff).toMatchObject({ skinsAdded: [50050], skinsRemoved: [], championsRemoved: [] });
    const manifest = ManifestSchema.parse(JSON.parse(await read(root, CURRENT_PATH)));
    expect(manifest).toMatchObject({ version: '16.24.1', previous: { version: '16.23.1', contentHash: first.report.contentHash } });
    expect(CatalogSchema.parse(JSON.parse(await read(root, catalogFile('16.23.1')))).contentHash).toBe(first.report.contentHash);
    expect((await validatePublished(root)).errors).toEqual([]);
  });

  it('échoue si le patch CommunityDragon correspondant n’existe pas (gaps G09)', async () => {
    const json = routes(fixture());
    json[sourceUrls('16.23.1', 'en_US').cdSkins] = 404;
    const r = await run(await tempRoot(), json);
    expect(r.status).toBe('failed');
    expect(r.report.errors[0]).toMatch(/CommunityDragon 16\.23 indisponible/);
  });

  it('T06 étape 5 : sans skinlines.json, publie quand même, familles depuis la dernière table validée', async () => {
    const root = await tempRoot();
    const ok = await run(root, routes(fixture()));
    const json = routes(fixture());
    json[sourceUrls('16.23.1', 'en_US').cdSkinlines] = 404;
    const down = await run(await tempRoot(), json);
    expect(down.status).toBe('published');
    expect(down.report.errors).toEqual([]);
    expect(down.report.warnings.join('\n')).toMatch(/skinlines\.json indisponible.*validée le 2026-11-27 sur 16\.23/);
    expect(down.report.familiesCoverage).toMatchObject({ namesVerified: false, coverage: 1, mapValidatedAt: '2026-11-27' });
    // Les skins ne sont pas bloqués et les familles sont identiques : seuls les noms ne sont pas revérifiés.
    expect(down.report.contentHash).toBe(ok.report.contentHash);
    const manifest = ManifestSchema.parse(JSON.parse(await read(root, CURRENT_PATH)));
    expect(manifest.familiesCoverage).toMatchObject({ namesVerified: true, nonBaseSkins: 48, mappedSkins: 48, unknownLines: [] });
  });

  it('T06 : écrit le rapport de rapprochement, et une ligne inconnue n’est rattachée à rien', async () => {
    const data = fixture();
    (data.cdSkins['50032'] as { skinLines: { id: number }[] }).skinLines.push({ id: 9999 });
    const root = await tempRoot();
    const r = await run(root, routes(data));
    expect(r.status).toBe('published');
    expect(r.report.warnings.join('\n')).toMatch(/ligne CommunityDragon inconnue 9999/);
    const reconcile = JSON.parse(await read(root, 'reports/reconcile-16.23.1.json')) as { unknownLines: unknown[] };
    expect(reconcile.unknownLines).toEqual([{ lineId: 9999, name: null, skins: [50032] }]);
    const catalog = CatalogSchema.parse(JSON.parse(await read(root, catalogFile('16.23.1'))));
    expect(catalog.skins.find((s) => s.id === 50032)?.familyIds).toEqual(['chosen-of-the-wolf']);
    expect(r.report.familiesCoverage).toMatchObject({ unknownLines: [9999], mappedSkins: 47 });
  });

  it('T06 : remplace un catalogue publié au schéma 1 en gardant sa chaîne de retour arrière', async () => {
    const root = await tempRoot();
    await run(root, routes(fixture()));
    const m = JSON.parse(await read(root, CURRENT_PATH)) as Record<string, unknown>;
    const hashV1 = `sha256-${'1'.repeat(64)}`;
    const prevV1 = { version: '16.22.1', contentHash: `sha256-${'2'.repeat(64)}` };
    await writeFile(join(root, CURRENT_PATH), JSON.stringify({ ...m, schemaVersion: 1, familiesCoverage: undefined, contentHash: hashV1, previous: prevV1 }));
    const c = JSON.parse(await read(root, catalogFile('16.23.1'))) as Record<string, unknown>;
    await writeFile(join(root, catalogFile('16.23.1')), JSON.stringify({ ...c, schemaVersion: 1, families: undefined }));
    expect((await readPublished(root)).state).toBe('outdated');
    expect((await validatePublished(root)).errors.join()).toMatch(/schéma 1 antérieur au schéma 2/);
    const r = await run(root, routes(fixture()));
    expect(r.status).toBe('published');
    expect(r.report.warnings).toContain('catalogue publié au schéma 1 : remplacé par le schéma 2');
    expect(ManifestSchema.parse(JSON.parse(await read(root, CURRENT_PATH))).previous).toEqual(prevV1);
    expect((await validatePublished(root)).errors).toEqual([]);
  });

  it('reprend une panne transitoire de Data Dragon', async () => {
    const data = fixture();
    const json = routes(data);
    let calls = 0;
    json[sourceUrls('16.23.1', 'en_US').championFull] = () => (++calls === 1 ? 503 : data.full);
    const r = await run(await tempRoot(), json);
    expect(r.status).toBe('published');
    expect(calls).toBe(2);
  });

  it('refuse de remplacer un catalogue publié illisible', async () => {
    const root = await tempRoot();
    await run(root, routes(fixture()));
    await writeFile(join(root, catalogFile('16.23.1')), '{"schemaVersion":1}');
    const r = await run(root, routes(fixture()));
    expect(r.status).toBe('failed');
    expect(r.report.errors.join()).toMatch(/catalogue publié illisible/);
  });
});

describe('T14 — passages planifiés', () => {
  const manifestOf = async (root: string) => ManifestSchema.parse(JSON.parse(await read(root, CURRENT_PATH)));
  const heads = (calls: { method: string }[]): number => calls.filter((c) => c.method === 'HEAD').length;

  it('E10 : patch avec un skin sans gamme, puis gammes en retard, puis rien : deux publications puis zéro', async () => {
    const root = await tempRoot();
    // Point de départ : le catalogue d'avant le patch (Swain Hextech 50011 pas encore sorti).
    const before = await run(root, routes(fixture()), { transformSource: scenarioTransform([{ kind: 'drop-skin', skinId: 50011 }]) });
    expect(before.status).toBe('published');

    // Passage 1 : le skin arrive, CommunityDragon ne lui donne pas encore de gamme.
    const p1 = await run(root, routes(fixture()), { transformSource: scenarioTransform([{ kind: 'strip-lines', skinId: 50011 }]) });
    expect(p1.status).toBe('published');
    expect(p1.report.diff?.skinsAdded).toEqual([50011]);
    const c1 = CatalogSchema.parse(JSON.parse(await read(root, catalogFile('16.23.1'))));
    expect(c1.skins.find((s) => s.id === 50011)?.familyIds).toEqual([]);

    // Passage 2 : la gamme est publiée en retard ; même version, rattachement, précédent = passage 1.
    const p2 = await run(root, routes(fixture()));
    expect(p2.report.errors).toEqual([]);
    expect(p2.status).toBe('published');
    const c2 = CatalogSchema.parse(JSON.parse(await read(root, catalogFile('16.23.1'))));
    expect(c2.skins.find((s) => s.id === 50011)?.familyIds).toEqual(['hextech']);
    expect((await manifestOf(root)).previous).toEqual({ version: '16.23.1', contentHash: p1.report.contentHash });
    // La copie à empreinte du passage 1 est gardée (retour arrière), le précédent se valide depuis elle.
    expect(await read(root, `public${catalogFilePath(p1.report.contentHash as string)}`)).toContain('"version": "16.23.1"');
    expect((await validatePublished(root)).warnings.join()).not.toMatch(/empreinte/);

    // Passage 3 : rien ne change, et aucune image n'est interrogée.
    const p3 = await run(root, routes(fixture()));
    expect(p3.status).toBe('unchanged');
    expect(heads(p3.calls)).toBe(0);
    expect(Object.keys(p3.report.durationsMs)).not.toContain('images');
  });

  it('un jeu invalide (une base manquante) n’est jamais publié : le catalogue servi reste le précédent (E7)', async () => {
    const root = await tempRoot();
    await run(root, routes(fixture()));
    const before = [await read(root, CURRENT_PATH), await read(root, catalogFile('16.23.1'))];
    const r = await run(root, routes(fixture()), { transformSource: scenarioTransform([{ kind: 'drop-base', alias: 'Swain' }]) });
    expect(r.status).toBe('failed');
    expect(r.report.errors.join('\n')).toMatch(/base/);
    expect([await read(root, CURRENT_PATH), await read(root, catalogFile('16.23.1'))]).toEqual(before);
  });

  it('skinlines.json en 503 sur un contenu identique : inchangé, l’état vérifié est gardé (pas de bandeau qui clignote)', async () => {
    const root = await tempRoot();
    await run(root, routes(fixture()));
    const r = await run(root, routes(fixture()), { transformSource: scenarioTransform([{ kind: 'skinlines-503' }]) });
    expect(r.status).toBe('unchanged');
    expect(r.report.warnings.join()).toMatch(/contenu inchangé/);
    expect((await manifestOf(root)).familiesCoverage.namesVerified).toBe(true);
  });

  it('skinlines.json en 503 sur un nouveau contenu : publié avec le dernier mapping vérifié (E6)', async () => {
    const root = await tempRoot();
    await run(root, routes(fixture()), { transformSource: scenarioTransform([{ kind: 'drop-skin', skinId: 50011 }]) });
    const r = await run(root, routes(fixture()), { transformSource: scenarioTransform([{ kind: 'skinlines-503' }]) });
    expect(r.status).toBe('published');
    expect((await manifestOf(root)).familiesCoverage).toMatchObject({ namesVerified: false, mapValidatedAt: '2026-11-27' });
  });

  it('une empreinte retirée par un retour arrière n’est pas republiée, sans interroger les images', async () => {
    const root = await tempRoot();
    await run(root, routes(fixture()), { transformSource: scenarioTransform([{ kind: 'drop-skin', skinId: 50011 }]) });
    const full = await run(await tempRoot(), routes(fixture()));
    await mkdir(join(root, 'data'), { recursive: true });
    await writeFile(join(root, REJECTED_PATH), JSON.stringify({ entries: [{ contentHash: full.report.contentHash, version: '16.23.1', rejectedAt: '2026-11-28', reason: 'test' }] }));
    const before = await read(root, CURRENT_PATH);
    const r = await run(root, routes(fixture()));
    expect(r.status).toBe('rejected');
    expect(r.report.warnings.join()).toMatch(/retirée le 2026-11-28 \(test\)/);
    expect(heads(r.calls)).toBe(0);
    expect(await read(root, CURRENT_PATH)).toBe(before);
  });

  it('garde des familles : une famille attendue sous le seuil bloque, une famille au seuil hors liste avertit', async () => {
    const root = await tempRoot();
    const first = await run(root, routes(fixture()), { transformSource: scenarioTransform([{ kind: 'drop-skin', skinId: 50011 }]) });
    const catalog = CatalogSchema.parse(JSON.parse(await read(root, catalogFile('16.23.1'))));
    const listed = catalog.families.filter((f) => f.listed).map((f) => f.name);
    const unlisted = catalog.families.find((f) => !f.listed && f.championCount > 0);
    expect(listed.length).toBeGreaterThan(0);
    expect(unlisted).toBeDefined();
    await mkdir(join(root, 'data'), { recursive: true });
    const target = (families: string[], documentedGaps: unknown[] = []) =>
      writeFile(join(root, TARGET_FAMILIES_PATH), JSON.stringify({ source: 't', receivedAt: '2026-11-27', families, documentedGaps }));

    await target([...listed, unlisted?.name as string]);
    const blocked = await run(root, routes(fixture()));
    expect(blocked.status).toBe('failed');
    expect(blocked.report.errors.join()).toMatch(new RegExp(`famille attendue « ${unlisted?.name ?? ''} » sous le seuil`));
    expect(ManifestSchema.parse(JSON.parse(await read(root, CURRENT_PATH))).contentHash).toBe(first.report.contentHash);

    // La première famille proposée sort de la liste cible : elle est publiée quand même, avec un avertissement.
    await target(['Ghost', ...listed.slice(1)], [{ name: 'Ghost', kind: 'missing', reason: 'test', source: 'test' }]);
    const warned = await run(root, routes(fixture()));
    expect(warned.report.errors).toEqual([]);
    expect(warned.status).toBe('published');
    expect(warned.report.warnings.join()).toMatch(new RegExp(`famille « ${listed[0] ?? ''} » proposée .* à ajouter par PR`));
  });
});

describe('catalogue publié du dépôt', () => {
  it('est valide hors ligne : invariants, manifeste, précédent, fixture T01 à version égale', async () => {
    // Quel que soit le patch publié par la synchro automatique (T14) : les comptes ne sont jamais figés ici.
    const r = await validatePublished(REPO_ROOT);
    expect(r.errors).toEqual([]);
    expect(r.manifest?.totals.skins).toBe(r.catalog?.skins.length);
  });

  it('D3 révisée (29/11) : chaque palier est une carte, avec la rareté et les gammes de son palier de départ', () => {
    const c = CatalogSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, `public/catalog/${ManifestSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, CURRENT_PATH), 'utf8'))).version}/catalog.json`), 'utf8')));
    const s = (id: number) => c.skins.find((x) => x.id === id);
    for (const [tier, start] of [[103086, 103085], [145071, 145070], [18080, 18079], [147002, 147001], [147003, 147001]] as const) {
      expect(s(tier), String(tier)).toBeDefined();
      expect(s(tier)?.rarityId).toBe(s(start)?.rarityId);
      expect(s(tier)?.familyIds).toEqual(s(start)?.familyIds);
    }
    expect(s(103086)?.name).toBe('Immortalized Legend Ahri');
    expect(s(103086)?.rarityId).toBe('transcendent');
  });

  it('16.23.1 (copie figée tests/fixtures) : 2 145 entrées (D3 révisée), Swain et Fizz, contrôles manuels T06', () => {
    const c = CatalogSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'tests/fixtures/catalog-16.23.1.json'), 'utf8')));
    expect(validateCatalog(c).errors).toEqual([]);
    expect({ champions: c.champions.length, skins: c.skins.length, bases: c.skins.filter((s) => s.isBase).length }).toEqual({ champions: 173, skins: 2145, bases: 173 });
    expect(c.skins.filter((s) => s.championId === 50).map((s) => s.id)).toEqual(SWAIN_IDS);
    expect(c.skins.filter((s) => s.championId === 105).map((s) => s.id)).toEqual(FIZZ_IDS);
    // T06 : contrôles manuels du ticket, figés ici (docs/familles-cibles.md §6).
    const f = (id: string) => c.families.find((x) => x.id === id);
    expect(f('star-guardian')).toMatchObject({ skinCount: 39, championCount: 27, listed: true });
    expect(f('project')).toMatchObject({ skinCount: 33, championCount: 28, listed: true });
    expect(f('program')).toMatchObject({ skinCount: 6, championCount: 6, listed: true });
    expect(f('blood-moon')).toMatchObject({ skinCount: 25, championCount: 23, listed: true });
    // 25 depuis la révision de D3 : les paliers de K/DA ALL OUT Seraphine.
    expect(f('kda')).toMatchObject({ skinCount: 25, championCount: 5, pinned: true, listed: true });
    expect(c.families.filter((x) => x.listed)).toHaveLength(107);
    const m = ManifestSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'tests/fixtures/manifest-16.23.1.json'), 'utf8')));
    expect(m).toMatchObject({ contentHash: c.contentHash, totals: { champions: 173, skins: 2145, bases: 173, lines: 107 } });
    expect(m.familiesCoverage).toMatchObject({ namesVerified: true, coverage: 1, unknownLines: [] });
  });
});
