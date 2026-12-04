import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CollectiblesManifest } from '../../src/catalog/collectibles.ts';
import { type Catalog, CatalogSchema } from '../../src/catalog/schema.ts';
import { ADDED_PATH } from './added.ts';
import { ITEM_HISTORY_PATH, ITEM_RULES_PATH } from './items.ts';
import { buildEmotes, buildIcons, syncCollectibles, type Teams, TEAMS_PATH, TeamsSchema, validateCollectibles } from './collectibles.ts';
import { smokeCollectibles } from './pipeline.ts';
import { buildReleases, parsePatchNotes, patchNoteOf, SKIN_RELEASES_PATH, SkinReleasesSchema } from './releases.ts';
import { REPO_ROOT } from './test-helpers.ts';

const catalog: Catalog = CatalogSchema.parse(JSON.parse(await readFile(join(REPO_ROOT, 'tests/fixtures/catalog-16.23.1.json'), 'utf8')));

const teams: Teams = {
  $comment: 'test', reviewedAt: '2026-12-01', cdragonPatch: '16.23',
  notTeams: ['K/DA', 'Korea Dream Team'],
  emotes: [{ id: 3532, name: 'Fnatic', team: 'Fnatic', source: 'name' }],
};
const icon = (id: number, title: string, extra: object = {}) => ({ id, title, imagePath: `/lol-game-data/assets/v1/profile-icons/${id}.jpg`, rarities: [{ region: 'riot', rarity: 1 }], ...extra });
const emote = (id: number, name: string, file = `${id}_Inventory.png`) => ({ id, name, inventoryIcon: file && `/lol-game-data/assets/ASSETS/Loadouts/SummonerEmotes/${file}` });

const ICONS = [
  icon(0, 'Blue Minion Bruiser Icon', { rarities: [{ region: 'riot', rarity: 0 }] }),
  icon(1000, '2016 LCL Hard Random', { esportsTeam: 'Hard Random', esportsEvent: 'LCL' }),
  icon(1117, '2016 MSI: NA', { esportsEvent: 'Mid-Season Invitational', rarities: [] }),
  icon(7337, 'K/DA Member Icon', { esportsTeam: 'K/DA' }),
  icon(501, 'Placeholder Icon'),
  icon(9999, 'Not live yet'),
];
const DD = { data: Object.fromEntries([0, 1000, 1117, 7337, 501].map((id) => [id, {}])) };
const EMOTES = [
  emote(0, '', 'Templates/Emote_FPO_Inventory.png'),
  emote(4, 'Mastery 4', ''),
  emote(3532, 'Fnatic', 'Esports/Worlds2020/EM_Worlds2020_FNC_01_Inventory.png'),
  emote(3557, 'Worlds 2020', 'Esports/Worlds2020/EM_Worlds2020_01_Inventory.png'),
  emote(10168, 'Placeholder Question Mark DO NOT TRANSLATE'),
];

describe('emotes and icons build', () => {
  it('keeps live, named icons; rarity from the official client table; team field minus the reviewed non-teams', () => {
    const items = buildIcons(ICONS, DD, teams);
    expect(items.map((i) => [i.id, i.rarityId, i.team])).toEqual([
      [0, 'standard', null],
      [1000, 'rare', 'Hard Random'],
      [1117, null, null], // MSI sans équipe, rareté inconnue : toujours classable
      [7337, 'rare', null], // K/DA n'est pas une équipe esport
    ]);
    expect(items[0]?.image).toBe('v1/profile-icons/0.jpg');
  });

  it('keeps emotes without an image, drops templates and “DO NOT TRANSLATE”; teams come from the ID table', () => {
    const items = buildEmotes(EMOTES, teams);
    expect(items.map((e) => [e.id, e.team])).toEqual([[4, null], [3532, 'Fnatic'], [3557, null]]);
    expect(items[0]?.image).toBeNull();
    expect(items.every((e) => e.rarityId === null)).toBe(true);
  });

  it('the versioned team table has unique IDs and no generic event', async () => {
    const t = TeamsSchema.parse(JSON.parse(await readFile(join(REPO_ROOT, TEAMS_PATH), 'utf8')));
    expect(new Set(t.emotes.map((e) => e.id)).size).toBe(t.emotes.length);
    const ids = new Set(t.emotes.map((e) => e.id));
    expect(ids.has(3532)).toBe(true);
    // Emotes génériques des Worlds, du MSI et des ligues.
    for (const generic of [3197, 3359, 3557, 3922, 4808]) expect(ids.has(generic), String(generic)).toBe(false);
  });
});

describe('release dates', () => {
  const html = (body: string) => `<script>{"publishedAt":"2026-11-17T19:00:00.000Z"}</script><h2>Mythic Shop</h2><p>Returning: Goth Annie</p>${body}<h3>The following chromas will be released this patch:</h3><p>Hextech Annie</p>`;

  it('reads only the list that follows the release sentence', () => {
    const r = parsePatchNotes(html('<p>The following skins will be released in this patch:</p><h4>Frostfire &amp; Co</h4><h4>Kai&#x27;Sa</h4>'));
    expect(r).toEqual({ date: '2026-11-17', names: ['Frostfire & Co', "Kai'Sa"] });
    expect(parsePatchNotes(html('<p>New skins!</p>'))).toBeNull();
  });

  it('matches exact names only; two notes for one skin leave it undated; champions use Universe', () => {
    const names = catalog.skins.filter((s) => !s.isBase).slice(0, 3);
    const [a, b, c] = names as [Catalog['skins'][number], Catalog['skins'][number], Catalog['skins'][number]];
    const note = (patch: string, date: string, list: string[]) => ({ patch, date, url: 'https://example.test/', names: list });
    const r = buildReleases(
      catalog,
      { $comment: '', patches: [note('26.1', '2026-01-07', [`${a.name} & ${b.name}`, `${c.name} Extra`]), note('26.2', '2026-01-21', [a.name])] },
      { champions: [{ slug: 'annie', name: 'Annie', 'release-date': '2009-02-21T00:00:00.000Z' }] },
      null,
    );
    expect(r.conflicting).toEqual([a.id]);
    expect(r.file.patches).toEqual([{ patch: '26.1', date: '2026-01-07', skins: [b.id] }]);
    expect(r.file.champions).toEqual({ 1: '2009-02-21' });
    // Universe en panne : les dates publiées sont gardées.
    expect(buildReleases(catalog, { $comment: '', patches: [] }, null, r.file).file.champions).toEqual({ 1: '2009-02-21' });
  });

  it('uses Riot’s patch names; the versioned list is valid and has each patch once', async () => {
    expect(patchNoteOf('16.23').patch).toBe('26.23');
    expect(patchNoteOf('14.5').patch).toBe('14.5');
    const notes = SkinReleasesSchema.parse(JSON.parse(await readFile(join(REPO_ROOT, SKIN_RELEASES_PATH), 'utf8')));
    expect(new Set(notes.patches.map((p) => p.patch)).size).toBe(notes.patches.length);
    expect(notes.patches.every((p) => p.url.startsWith('https://www.leagueoflegends.com/'))).toBe(true);
  });
});

describe('emotes, icons and dates sync', () => {
  const setup = async () => {
    const root = await mkdtemp(join(tmpdir(), 'los-extras-'));
    await mkdir(join(root, 'data'));
    await writeFile(join(root, TEAMS_PATH), JSON.stringify(teams));
    await writeFile(join(root, SKIN_RELEASES_PATH), JSON.stringify({ $comment: 'test', patches: [] }));
    const empty = (scanned: string) => ({ scanned, gaps: [], undated: [], patches: [{ patch: '16.22', ids: [0, 4] }] });
    await writeFile(join(root, ADDED_PATH), JSON.stringify({ $comment: 'test', emote: empty('16.23'), icon: empty('16.23') }));
    // Objets (T22) : historique déjà à jour, règles réelles ; 120 objets, au-dessus du seuil d'une archive cassée.
    await writeFile(join(root, ITEM_HISTORY_PATH), JSON.stringify({ $comment: 'test', scanned: '16.23', gaps: [], ids: {} }));
    await writeFile(join(root, ITEM_RULES_PATH), await readFile(join(REPO_ROOT, ITEM_RULES_PATH), 'utf8'));
    const items = { data: Object.fromEntries(Array.from({ length: 120 }, (_, i) => [1000 + i, { name: `Item ${i}`, maps: { 11: true, 12: i % 2 === 0 } }])) };
    const state: { icons: unknown[]; emotes: unknown[]; down: RegExp | null } = { icons: ICONS, emotes: EMOTES, down: null };
    const fetch = (url: string): Promise<Response> => {
      if (state.down?.test(url)) return Promise.resolve(new Response('', { status: 404 }));
      const json = (v: unknown) => Promise.resolve(new Response(JSON.stringify(v)));
      if (url.endsWith('summoner-icons.json')) return json(state.icons);
      if (url.endsWith('summoner-emotes.json')) return json(state.emotes);
      if (url.endsWith('profileicon.json')) return json(DD);
      if (url.endsWith('item.json')) return json(items);
      if (url.includes('champion-browse')) return json({ champions: [{ slug: 'annie', name: 'Annie', 'release-date': '2009-02-21T00:00:00.000Z' }] });
      if (url.includes('-notes/')) return Promise.resolve(new Response('', { status: 404 }));
      return Promise.resolve(new Response('', { status: 200 }));
    };
    const run = () => syncCollectibles({ root, fetch, catalog, net: { attempts: 1 } });
    return { root, state, run };
  };

  it('publishes, then is unchanged; a missing patch note is only a warning', async () => {
    const { root, run } = await setup();
    const first = await run();
    expect(first.status).toBe('published');
    expect(first.manifest).toMatchObject({ emote: { total: 3, withTeam: 1, withRarity: 0, withAdded: 3 }, icon: { total: 4, withTeam: 1, withRarity: 3, withAdded: 4 }, item: { total: 120, withAdded: 120 }, releases: { champions: 1 } });
    expect(first.warnings.join()).toContain('introuvables');
    expect((await validateCollectibles(root)).errors).toEqual([]);
    expect((await run()).status).toBe('unchanged');
  });

  it('new objects are added; a failing or shrinking source keeps the published part, the other one moves on', async () => {
    const { root, state, run } = await setup();
    await run();
    state.down = /summoner-icons/;
    state.emotes = [...EMOTES, emote(5200, 'Brand new')];
    const r = await run();
    expect(r.status).toBe('published');
    expect(r.manifest).toMatchObject({ emote: { total: 4 }, icon: { total: 4 } });
    expect(r.warnings.join()).toContain('icon : version publiée gardée');
    state.down = null;
    state.emotes = [emote(3532, 'Fnatic')];
    const shrunk = await run();
    expect(shrunk.manifest?.emote.total).toBe(4);
    expect(shrunk.warnings.join()).toContain('4 → 1');
    // Les fichiers du manifeste précédent restent servis aux pages déjà ouvertes.
    expect((await readdir(join(root, 'public/collectibles-files'))).length).toBeGreaterThanOrEqual(3);
  });

  it('an unreadable history keeps the published patches and blocks nothing; unknown fields are refused in published files', async () => {
    const { root, state, run } = await setup();
    await run();
    await writeFile(join(root, ADDED_PATH), '{');
    state.emotes = [...EMOTES, emote(5200, 'Brand new')];
    const r = await run();
    expect(r.manifest?.emote).toMatchObject({ total: 4, withAdded: 3 });
    expect(r.warnings.join()).toContain('patchs d’ajout publiés gardés');
    const path = join(root, 'public/collectibles/current.json');
    await writeFile(path, JSON.stringify({ ...r.manifest, extra: 1 }));
    expect((await validateCollectibles(root)).errors.join()).toContain('champ inconnu');
  });

  it('a first sync without its sources fails without writing anything', async () => {
    const { root, state, run } = await setup();
    state.down = /summoner-emotes/;
    expect((await run()).status).toBe('failed');
    expect((await validateCollectibles(root)).errors).not.toEqual([]);
  });

  it('the smoke check verifies the served files and waits for the expected manifest', async () => {
    const { root, run } = await setup();
    const { manifest } = (await run()) as { manifest: CollectiblesManifest };
    let calls = 0;
    const serve = async (url: string): Promise<Response> => {
      const path = new URL(url).pathname;
      if (path.endsWith('current.json')) return ++calls === 1 ? new Response('', { status: 404 }) : new Response(JSON.stringify(manifest));
      return new Response(await readFile(join(root, 'public', path)), { headers: { 'cache-control': 'public, immutable' } });
    };
    let t = 0;
    const opts = { timeoutMs: 100, now: () => t, sleep: () => { t += 10; return Promise.resolve(); } };
    const checks = await smokeCollectibles('https://example.test', manifest, serve, opts);
    expect(checks.map((c) => c.ok)).toEqual([true, true, true, true, true]);
    const missing = await smokeCollectibles('https://example.test', manifest, () => Promise.resolve(new Response('', { status: 404 })));
    expect(missing).toEqual([{ name: 'emotes et icônes', ok: false, detail: 'HTTP 404' }]);
  });
});
