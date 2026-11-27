import { describe, expect, it } from 'vitest';
import { type FetchLike, HttpError, getJson, headStatus, pool } from './net.ts';

const noSleep = (): Promise<void> => Promise.resolve();
function scripted(responses: (number | Error)[]): { fetch: FetchLike; calls: string[] } {
  const calls: string[] = [];
  const fetch: FetchLike = (url, init) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    const r = responses.shift() ?? 500;
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve(new Response(r === 200 ? '{"ok":true}' : null, { status: r }));
  };
  return { fetch, calls };
}

describe('getJson', () => {
  it('reprend après une erreur réseau puis un 503', async () => {
    const n = scripted([new Error('ECONNRESET'), 503, 200]);
    await expect(getJson('u', { fetch: n.fetch, sleep: noSleep })).resolves.toEqual({ ok: true });
    expect(n.calls).toHaveLength(3);
  });
  it('ne reprend pas un 404', async () => {
    const n = scripted([404, 200]);
    await expect(getJson('u', { fetch: n.fetch, sleep: noSleep })).rejects.toBeInstanceOf(HttpError);
    expect(n.calls).toHaveLength(1);
  });
  it('abandonne après le nombre de tentatives', async () => {
    const n = scripted([503, 503, 503]);
    await expect(getJson('u', { fetch: n.fetch, sleep: noSleep, attempts: 3 })).rejects.toThrow('HTTP 503');
    expect(n.calls).toHaveLength(3);
  });
  it('attend de façon exponentielle', async () => {
    const waits: number[] = [];
    const n = scripted([503, 503, 200]);
    await getJson('u', { fetch: n.fetch, baseDelayMs: 100, sleep: (ms) => { waits.push(ms); return Promise.resolve(); } });
    expect(waits).toEqual([100, 200]);
  });
});

describe('headStatus', () => {
  it('renvoie 403 sans reprise', async () => {
    const n = scripted([403]);
    expect(await headStatus('u', { fetch: n.fetch, sleep: noSleep })).toBe(403);
    expect(n.calls).toEqual(['HEAD u']);
  });
  it('se replie sur GET si HEAD est refusé (405)', async () => {
    const n = scripted([405, 200]);
    expect(await headStatus('u', { fetch: n.fetch, sleep: noSleep })).toBe(200);
    expect(n.calls).toEqual(['HEAD u', 'GET u']);
  });
  it('0 si le réseau échoue à chaque tentative, dernier statut si 5xx persistant', async () => {
    expect(await headStatus('u', { fetch: scripted([new Error('x'), new Error('x')]).fetch, sleep: noSleep, attempts: 2 })).toBe(0);
    expect(await headStatus('u', { fetch: scripted([502, 502]).fetch, sleep: noSleep, attempts: 2 })).toBe(502);
  });
});

describe('pool', () => {
  it("garde l'ordre et borne la concurrence", async () => {
    let active = 0;
    let peak = 0;
    const out = await pool([5, 1, 4, 2, 3, 0, 6], 3, async (x) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, x));
      active--;
      return x * 10;
    });
    expect(out).toEqual([50, 10, 40, 20, 30, 0, 60]);
    expect(peak).toBe(3);
  });
  it('liste vide', async () => {
    expect(await pool([], 6, () => Promise.resolve(1))).toEqual([]);
  });
});
