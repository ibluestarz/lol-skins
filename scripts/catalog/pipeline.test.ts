import { execFile } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { ManifestSchema } from '../../src/catalog/schema.ts';
import { type Git, decide, readRemoteManifest, renderSmoke, rollbackCatalog, smoke, waitForHash } from './pipeline.ts';
import { CURRENT_PATH, readPublished, readRejected, validatePublished } from './published.ts';
import { scenarioTransform } from './scenarios.ts';
import { syncCatalog } from './sync.ts';
import { fakeNet, fixture, routes, tempRoot } from './test-helpers.ts';
import type { FetchLike } from './net.ts';

const H1 = `sha256-${'1'.repeat(64)}`;
const H2 = `sha256-${'2'.repeat(64)}`;
const NOW = Date.parse('2026-11-28T12:00:00Z');

describe('decide', () => {
  const base = { prodHash: H1, repoHash: H1, repoCommittedAt: NOW - 3_600_000, now: NOW };
  it('E10 : publié → publication ; inchangé et servi → rien ; échec → rien n’est publié', () => {
    expect(decide({ ...base, status: 'published' }).action).toBe('publish');
    expect(decide({ ...base, status: 'unchanged' }).action).toBe('none');
    expect(decide({ ...base, status: 'failed' }).action).toBe('fail');
  });
  it('reprise : la production en retard sur main après le délai de grâce → rattrapage', () => {
    expect(decide({ ...base, status: 'unchanged', prodHash: H2 }).action).toBe('catch-up');
    expect(decide({ ...base, status: 'rejected', prodHash: H2 }).action).toBe('catch-up');
    expect(decide({ ...base, status: 'unchanged', prodHash: H2, repoCommittedAt: NOW - 60_000 })).toMatchObject({ action: 'none', reason: expect.stringMatching(/en cours \(1 min\)/) as string });
  });
  it('production inconnue : rien, avec la raison', () => {
    expect(decide({ ...base, status: 'unchanged', prodHash: null }).reason).toMatch(/non comparée/);
    expect(decide({ ...base, status: 'rejected' }).reason).toMatch(/retirée/);
  });
});

/** Faux site : sert le dépôt temporaire `root` comme le ferait Workers Static Assets (avec _headers). */
function siteOf(root: string, opts: { noindex?: boolean } = {}): FetchLike {
  return async (input) => {
    const path = new URL(input).pathname;
    const headers = new Headers();
    if (opts.noindex !== false) headers.set('x-robots-tag', 'noindex, nofollow');
    if (path.startsWith('/catalog-files/')) headers.set('cache-control', 'public, max-age=31536000, immutable');
    else headers.set('cache-control', 'public, max-age=0, must-revalidate');
    if (path === '/' || path.startsWith('/edit/')) return new Response('<div id="root"></div>', { status: 200, headers });
    try {
      return new Response(await readFile(join(root, 'public', path), 'utf8'), { status: 200, headers });
    } catch {
      return new Response('not found', { status: 404, headers });
    }
  };
}

async function published(transform?: Parameters<typeof scenarioTransform>[0]) {
  const root = await tempRoot();
  const net = fakeNet(routes(fixture()));
  const t = transform ? scenarioTransform(transform) : undefined;
  const r = await syncCatalog({ root, fetch: net.fetch, net: { sleep: () => Promise.resolve() }, ...(t ? { transformSource: t } : {}) });
  return { root, hash: r.report.contentHash as string, net };
}

describe('smoke', () => {
  it('valide manifeste, catalogue, empreinte recalculée, pages, cache et noindex', async () => {
    const { root, hash } = await published();
    const r = await smoke('https://staging.example/', hash, siteOf(root));
    expect(r.checks.filter((c) => !c.ok)).toEqual([]);
    expect(r.ok).toBe(true);
    expect(renderSmoke('staging', r)).toMatch(/^### ✔ staging/);
    expect((await readRemoteManifest('https://staging.example', siteOf(root)))?.contentHash).toBe(hash);
  });
  it('échoue sur une autre empreinte, sans noindex, ou injoignable', async () => {
    const { root } = await published();
    expect((await smoke('https://s.example', H1, siteOf(root))).checks.find((c) => c.name === 'empreinte servie')?.ok).toBe(false);
    expect((await smoke('https://s.example', null, siteOf(root, { noindex: false }))).ok).toBe(false);
    const down: FetchLike = () => Promise.reject(new Error('ECONNREFUSED'));
    expect(await smoke('https://s.example', null, down)).toMatchObject({ ok: false, checks: [{ name: 'réseau', ok: false }] });
    expect(await readRemoteManifest('https://s.example', down)).toBeNull();
  });
  it('waitForHash attend le déploiement, puis abandonne après le délai', async () => {
    const { root, hash } = await published();
    let t = 0;
    let served = false;
    const site = siteOf(root);
    const flaky: FetchLike = (u, i) => (served || !u.includes('current.json') ? site(u, i) : Promise.resolve(new Response('', { status: 404 })));
    const ok = await waitForHash('https://p.example', hash, flaky, { now: () => t, sleep: (ms) => { t += ms; served = t >= 30_000; return Promise.resolve(); }, intervalMs: 15_000 });
    expect(ok.ok).toBe(true);
    const late = await waitForHash('https://p.example', H1, site, { now: () => t, sleep: (ms) => { t += ms; return Promise.resolve(); }, timeoutMs: 60_000 });
    expect(late.ok).toBe(false);
    expect(late.checks[0]).toMatchObject({ name: 'déploiement', ok: false });
  });
});

const exec = promisify(execFile);
const gitIn = (root: string): Git => ({ run: async (args) => (await exec('git', args, { cwd: root })).stdout });

describe('rollbackCatalog', () => {
  it('rebascule vers previous depuis l’historique git, à l’octet près, et retire l’empreinte fautive', async () => {
    const { root, hash: h1, net } = await published([{ kind: 'strip-lines', skinId: 50011 }]);
    const git = gitIn(root);
    await git.run(['init', '-q', '-b', 'main']);
    await git.run(['-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '-A']);
    await git.run(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'p1']);
    const p1Current = await readFile(join(root, CURRENT_PATH), 'utf8');
    const r2 = await syncCatalog({ root, fetch: net.fetch, net: { sleep: () => Promise.resolve() } });
    expect(r2.status).toBe('published');
    await git.run(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-am', 'p2']);
    await git.run(['add', '-A']);
    await git.run(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'p2 files']);

    const rb = await rollbackCatalog(root, git, { reason: 'gamme fausse', today: '2026-11-28' });
    expect(rb.to.contentHash).toBe(h1);
    expect(rb.from.contentHash).toBe(r2.report.contentHash);
    expect(await readFile(join(root, CURRENT_PATH), 'utf8')).toBe(p1Current);
    expect((await readPublished(root)).state).toBe('ok');
    expect((await validatePublished(root)).errors).toEqual([]);
    // Seules les copies servies par l'état rétabli restent (la copie retirée part).
    expect(await readdir(join(root, 'public/catalog-files'))).toEqual([`${h1.slice(7, 23)}.json`]);
    expect((await readRejected(root)).entries).toEqual([{ contentHash: r2.report.contentHash, version: '16.23.1', rejectedAt: '2026-11-28', reason: 'gamme fausse' }]);

    // Le passage suivant reconstruit l'empreinte retirée : il ne la republie pas.
    const again = await syncCatalog({ root, fetch: net.fetch, net: { sleep: () => Promise.resolve() } });
    expect(again.status).toBe('rejected');
    expect(ManifestSchema.parse(JSON.parse(await readFile(join(root, CURRENT_PATH), 'utf8'))).contentHash).toBe(h1);
  });

  it('refuse sans previous, ou sans commit qui le publie', async () => {
    const { root } = await published();
    const git = gitIn(root);
    await git.run(['init', '-q']);
    await expect(rollbackCatalog(root, git, { reason: 'r', today: '2026-11-28' })).rejects.toThrow(/pas de previous/);
    const net = fakeNet(routes(fixture()));
    await syncCatalog({ root, fetch: net.fetch, net: { sleep: () => Promise.resolve() }, transformSource: scenarioTransform([{ kind: 'strip-lines', skinId: 50011 }]) });
    await expect(rollbackCatalog(root, git, { reason: 'r', today: '2026-11-28' })).rejects.toThrow(/aucun commit/);
  });
});
