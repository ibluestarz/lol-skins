import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CORRUPT_KEY, getSaveStatus, parseStore, readStore, setSaveStatus, STORE_KEY, subscribeSaveStatus, writeStore } from './storage.ts';

/** Faux `localStorage` : un Map, et un interrupteur pour simuler un quota plein. */
function fakeStorage() {
  const map = new Map<string, string>();
  const state = { failWrites: false, failReads: false };
  const ls = {
    getItem: (k: string) => {
      if (state.failReads) throw new Error('SecurityError');
      return map.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (state.failWrites) throw new DOMException('quota', 'QuotaExceededError');
      map.set(k, v);
    },
    removeItem: (k: string) => map.delete(k),
    clear: () => {
      map.clear();
    },
    key: () => null,
    get length() {
      return map.size;
    },
  };
  return { ls, map, state };
}

let fake: ReturnType<typeof fakeStorage>;

beforeEach(() => {
  fake = fakeStorage();
  vi.stubGlobal('localStorage', fake.ls);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const req = (drafts: Record<string, unknown>, lastScope: Record<string, string> = {}) => ({
  drafts: new Map(Object.entries(drafts)),
  quarantine: new Map<string, unknown>(),
  lastScope,
  now: new Date('2026-11-28T10:00:00Z'),
});

describe('storage', () => {
  it('reads nothing as an empty store', () => {
    expect(readStore()).toEqual({ ok: true, data: { drafts: {}, lastScope: {}, quarantine: {}, savedAt: null } });
  });

  it('writes then reads back', () => {
    expect(writeStore(req({ 'full:all': { a: 1 } }, { full: 'full:all' }))).not.toBeNull();
    const back = readStore();
    expect(back.data.drafts).toEqual({ 'full:all': { a: 1 } });
    expect(back.data.lastScope).toEqual({ full: 'full:all' });
    expect(back.data.savedAt).toBe('2026-11-28T10:00:00.000Z');
    expect(JSON.parse(fake.map.get(STORE_KEY) ?? '')).toMatchObject({ v: 1 });
  });

  it('merges with what another tab wrote instead of overwriting it', () => {
    writeStore(req({ 'single:105': { other: true } }, { single: 'single:105' }));
    writeStore(req({ 'full:all': { mine: true } }, { full: 'full:all' }));
    expect(readStore().data.drafts).toEqual({ 'single:105': { other: true }, 'full:all': { mine: true } });
    expect(readStore().data.lastScope).toEqual({ single: 'single:105', full: 'full:all' });
  });

  it('keeps quarantined drafts', () => {
    writeStore({ ...req({}), quarantine: new Map([['full:all', { future: 1 }]]) });
    expect(readStore().data.quarantine).toEqual({ 'full:all': { future: 1 } });
  });

  it('returns null when the browser refuses the write (quota, blocked storage)', () => {
    fake.state.failWrites = true;
    expect(writeStore(req({ 'full:all': {} }))).toBeNull();
  });

  it('reports blocked storage on read', () => {
    fake.state.failReads = true;
    expect(readStore().ok).toBe(false);
  });

  it('copies unreadable content aside, once, and starts empty', () => {
    fake.map.set(STORE_KEY, '{oops');
    expect(readStore()).toMatchObject({ ok: true, data: { drafts: {} } });
    expect(fake.map.get(CORRUPT_KEY)).toBe('{oops');
    expect(fake.map.get(STORE_KEY)).toBe('{oops');
    fake.map.set(STORE_KEY, JSON.stringify({ v: 9, drafts: {} }));
    readStore();
    expect(fake.map.get(CORRUPT_KEY)).toBe(JSON.stringify({ v: 9, drafts: {} }));
  });

  it('reports a failed backup copy as unavailable storage', () => {
    fake.map.set(STORE_KEY, 'not json');
    fake.state.failWrites = true;
    expect(readStore().ok).toBe(false);
  });

  it('parses only the v1 shape', () => {
    expect(parseStore(null).corrupt).toBe(false);
    expect(parseStore('[]').corrupt).toBe(true);
    expect(parseStore(JSON.stringify({ v: 1, drafts: [] })).corrupt).toBe(true);
    expect(parseStore(JSON.stringify({ v: 1, drafts: {} })).corrupt).toBe(false);
  });
});

describe('save status', () => {
  it('notifies on change only, and counts saves', () => {
    const seen: string[] = [];
    const off = subscribeSaveStatus(() => seen.push(getSaveStatus().state));
    const before = getSaveStatus().saves;
    setSaveStatus('saved');
    setSaveStatus('saved');
    setSaveStatus('error');
    setSaveStatus('error');
    off();
    expect(seen).toEqual(['saved', 'saved', 'error']);
    expect(getSaveStatus().saves).toBe(before + 2);
  });
});
