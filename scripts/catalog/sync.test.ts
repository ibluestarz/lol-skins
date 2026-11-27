import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogSchema, ManifestSchema } from '../../src/catalog/schema.ts';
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
    expect(manifest).toMatchObject({ version: '16.23.1', cdragonPatch: '16.23', locale: 'en_US', syncedAt: '2026-11-27T12:00:00.000Z', path: '/catalog/16.23.1/catalog.json', previous: null });
    expect(manifest.contentHash).toBe(catalog.contentHash);
    expect(manifest.totals).toEqual({ champions: 4, skins: 50, bases: 4 });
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
    expect(r.manifest?.totals).toEqual({ champions: 173, skins: 2140, bases: 173 });
    const c = r.catalog;
    expect(c?.skins.filter((s) => s.championId === 50).map((s) => s.id)).toEqual(SWAIN_IDS);
    expect(c?.skins.filter((s) => s.championId === 105).map((s) => s.id)).toEqual(FIZZ_IDS);
  });
});
