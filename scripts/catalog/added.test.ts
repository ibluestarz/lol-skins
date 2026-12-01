import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { patchOrder, riotPatchName } from '../../src/catalog/patchName.ts';
import { ADDED_PATH, addedIndex, AddedHistorySchema, formatAdded, idsOf, lastVersions, recordSnapshots, type TypeHistory, updateHistory } from './added.ts';
import { REPO_ROOT } from './test-helpers.ts';

const empty: TypeHistory = { scanned: null, gaps: [], undated: [], patches: [] };

describe('patch names', () => {
  it('orders by number and follows the names of Riot’s notes', () => {
    expect(['10.1', '9.2', '9.10'].sort((a, b) => patchOrder(a) - patchOrder(b))).toEqual(['9.2', '9.10', '10.1']);
    expect(['3.6', '14.24', '15.1', '15.3', '15.4', '15.24', '16.1', '16.23'].map(riotPatchName)).toEqual(['3.6', '14.24', '25.S1.1', '25.S1.3', '25.04', '25.24', '26.1', '26.23']);
  });
});

describe('patch added (T20)', () => {
  it('first archive and the one after a gap are “at latest”; an ID that leaves and comes back keeps its patch', () => {
    const h = recordSnapshots(empty, [
      { patch: '9.1', ids: [1, 2] },
      { patch: '9.2', ids: [1, 2, 3] },
      { patch: '9.3', ids: null },
      { patch: '9.4', ids: [1, 2, 3, 4] },
      { patch: '9.5', ids: [1, 2, 3, 4, 5] },
    ]);
    expect(h).toMatchObject({ scanned: '9.5', gaps: ['9.3'] });
    expect([...addedIndex(h)]).toEqual([[1, { patch: '9.1', atLatest: true }], [2, { patch: '9.1', atLatest: true }], [3, { patch: '9.2' }], [4, { patch: '9.4', atLatest: true }], [5, { patch: '9.5' }]]);
    const many = Array.from({ length: 40 }, (_, i) => i);
    const back = recordSnapshots(empty, [{ patch: '9.1', ids: [] }, { patch: '9.2', ids: many }, { patch: '9.3', ids: many.slice(1) }, { patch: '9.4', ids: many }]);
    expect(addedIndex(back).get(0)).toEqual({ patch: '9.2' });
  });

  it('a truncated archive counts as missing; the current patch can grow; undated IDs have no patch', () => {
    const many = Array.from({ length: 40 }, (_, i) => i);
    const h = recordSnapshots(empty, [{ patch: '9.1', ids: [] }, { patch: '9.2', ids: many }, { patch: '9.3', ids: [1, 99] }]);
    expect(h.gaps).toEqual(['9.3']);
    const grown = recordSnapshots(recordSnapshots({ ...empty, scanned: '9.1' }, [{ patch: '9.2', ids: [1] }]), [{ patch: '9.2', ids: [1, 2] }]);
    expect(grown.patches).toEqual([{ patch: '9.2', ids: [1, 2] }]);
    expect(addedIndex({ ...grown, undated: [2] }).has(2)).toBe(false);
  });

  it('skips emote templates (name or placeholder art) but not real art whose file says “do_not_translate”; ignores “placeholder” keys', () => {
    const e = (id: number, name: string, file: string) => ({ id, name, inventoryIcon: `/x/SummonerEmotes/${file}` });
    expect(idsOf.emote([e(1, '', 'a.png'), e(2, 'X DO NOT TRANSLATE', 'a.png'), e(5208, 'Mystery Emote', '99_Placeholder_do_not_translate.png'), e(5200, 'Bubblegum Pop', '5200_glow_fix_do_not_translate.png')])).toEqual([5200]);
    expect(idsOf.icon({ data: { 0: {}, placeholder: {}, 7: {} } })).toEqual([0, 7]);
  });

  it('reads every patch missed since the last run; 404 is a gap; another failure changes nothing', async () => {
    expect([...lastVersions(['9.10.2', '9.10.1', '9.2.1', '0.154.3', 'lolpatch_3.7'])]).toEqual([['9.2', '9.2.1'], ['9.10', '9.10.2']]);
    const history = recordSnapshots({ ...empty, scanned: '9.0' }, [{ patch: '9.1', ids: [1] }]);
    const asked: string[] = [];
    let broken = 404;
    const fetch = (url: string): Promise<Response> => {
      asked.push(url);
      if (url.endsWith('versions.json')) return Promise.resolve(new Response(JSON.stringify(['9.5.1', '9.4.1', '9.3.1', '9.2.1', '9.1.1'])));
      if (url.includes('/9.3.1/')) return Promise.resolve(new Response('', { status: broken }));
      const ids = url.includes('/9.1.1/') ? [1] : url.includes('/9.2.1/') ? [1, 2] : [1, 2, 4];
      return Promise.resolve(new Response(JSON.stringify({ data: Object.fromEntries(ids.map((i) => [i, {}])) })));
    };
    const net = { fetch, attempts: 1 };
    const current = { patch: '9.5', ids: [1, 2, 4, 5] };
    const next = await updateHistory('icon', history, current, net);
    expect([...addedIndex(next)]).toEqual([[1, { patch: '9.1' }], [2, { patch: '9.2' }], [4, { patch: '9.4', atLatest: true }], [5, { patch: '9.5' }]]);
    broken = 403;
    await expect(updateHistory('icon', history, current, net)).rejects.toThrow('403');
    asked.length = 0;
    expect(await updateHistory('icon', next, current, net)).toEqual(next);
    expect(await updateHistory('icon', next, { patch: '9.4', ids: [1, 77] }, net)).toBe(next);
    expect(asked).toEqual([]); // même patch ou patch plus ancien : aucune requête
  });

  it('the versioned history is valid, formatted, and has each ID once', async () => {
    const text = await readFile(join(REPO_ROOT, ADDED_PATH), 'utf8');
    const h = AddedHistorySchema.parse(JSON.parse(text));
    expect(formatAdded(h)).toBe(text);
    for (const type of ['emote', 'icon'] as const) {
      const ids = h[type].patches.flatMap((p) => p.ids);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(addedIndex(h.icon).has(29)).toBe(false);
  });
});
