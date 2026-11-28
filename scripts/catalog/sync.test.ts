import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogSchema, catalogFilePath, ManifestSchema } from '../../src/catalog/schema.ts';
import { CURRENT_PATH, catalogFile, readPublished, validatePublished } from './published.ts';
import { DDRAGON, sourceUrls, syncCatalog } from './sync.ts';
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
    expect(manifest.totals).toEqual({ champions: 4, skins: 50, bases: 4, lines: catalog.families.filter((f) => f.listed).length });
    expect(catalog.skins.filter((s) => s.championId === 50).map((s) => s.id)).toEqual(SWAIN_IDS);
    expect(catalog.skins.filter((s) => s.championId === 105).map((s) => s.id)).toEqual(FIZZ_IDS);

    const report = JSON.parse(await read(root, 'reports/sync-16.23.1.json')) as typeof r.report;
    expect(report).toMatchObject({ status: 'published', version: '16.23.1', images: { checked: 107, ok: 100, overridden: 7, failed: 0, staleOverrides: [] } });
    expect(Object.keys(report.durationsMs)).toEqual(['resolve', 'fetch', 'build', 'images', 'validate', 'write', 'total']);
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
    fizz.skins = fizz.skins.filter((s) => !['105025', '105026', '105035'].includes(s.id)); // 3 sur 50 = 6 %
    const r = await run(root, routes(data));
    expect(r.status).toBe('failed');
    expect(r.report.errors.join('\n')).toMatch(/baisse de 6\.00 %/);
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
    expect(manifest.familiesCoverage).toMatchObject({ namesVerified: true, nonBaseSkins: 46, mappedSkins: 46, unknownLines: [] });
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
    expect(r.report.familiesCoverage).toMatchObject({ unknownLines: [9999], mappedSkins: 45 });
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

describe('catalogue publié du dépôt', () => {
  it('est valide hors ligne : invariants, manifeste, fixture T01 (2 140 entrées, Swain et Fizz)', async () => {
    const r = await validatePublished(REPO_ROOT);
    expect(r.errors).toEqual([]);
    expect(r.manifest?.totals).toEqual({ champions: 173, skins: 2140, bases: 173, lines: 107 });
    const c = r.catalog;
    expect(c?.skins.filter((s) => s.championId === 50).map((s) => s.id)).toEqual(SWAIN_IDS);
    expect(c?.skins.filter((s) => s.championId === 105).map((s) => s.id)).toEqual(FIZZ_IDS);
    // T06 : contrôles manuels du ticket, figés ici (docs/familles-cibles.md §6).
    const f = (id: string) => c?.families.find((x) => x.id === id);
    expect(f('star-guardian')).toMatchObject({ skinCount: 39, championCount: 27, listed: true });
    expect(f('project')).toMatchObject({ skinCount: 33, championCount: 28, listed: true });
    expect(f('program')).toMatchObject({ skinCount: 6, championCount: 6, listed: true });
    expect(f('blood-moon')).toMatchObject({ skinCount: 25, championCount: 23, listed: true });
    expect(f('kda')).toMatchObject({ skinCount: 23, championCount: 5, pinned: true, listed: true });
    expect(c?.families.filter((x) => x.listed)).toHaveLength(107);
    expect(r.manifest?.familiesCoverage).toMatchObject({ namesVerified: true, coverage: 1, unknownLines: [] });
  });
});
