import { describe, expect, it } from 'vitest';
import { COALESCE_MS, emptyHistory, HISTORY_LIMIT, record, redo, undo } from './history.ts';

describe('history', () => {
  it('undoes then redoes in order', () => {
    let h = emptyHistory<string>();
    h = record(h, 'a', { label: 'to b' }, 0).history;
    h = record(h, 'b', { label: 'to c', card: 7 }, 5000).history;
    const u1 = undo(h, 'c');
    expect(u1?.state).toBe('b');
    expect(u1?.entry).toMatchObject({ label: 'to c', card: 7 });
    const u2 = u1 && undo(u1.history, 'b');
    expect(u2?.state).toBe('a');
    expect(u2 && undo(u2.history, 'a')).toBeNull();
    const r1 = u2 && redo(u2.history, 'a');
    expect(r1?.state).toBe('b');
    const r2 = r1 && redo(r1.history, 'b');
    expect(r2?.state).toBe('c');
    expect(r2 && redo(r2.history, 'c')).toBeNull();
  });

  it(`keeps at most ${HISTORY_LIMIT} states`, () => {
    let h = emptyHistory<number>();
    for (let i = 0; i < 45; i++) h = record(h, i, { label: `${i}` }, i * 5000).history;
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]?.state).toBe(45 - HISTORY_LIMIT);
  });

  it('a new change clears what could be redone', () => {
    let h = emptyHistory<string>();
    h = record(h, 'a', { label: 'x' }, 0).history;
    const u = undo(h, 'b');
    expect(u?.history.future).toHaveLength(1);
    h = record(u?.history ?? h, 'a', { label: 'y' }, 9000).history;
    expect(h.future).toHaveLength(0);
  });

  it('coalesces quick changes with the same tag (typing a tier name)', () => {
    let h = emptyHistory<string>();
    const first = record(h, 'S', { label: 'renamed L', tag: 'rename:t1' }, 0);
    h = first.history;
    const second = record(h, 'L', { label: 'renamed Le', tag: 'rename:t1' }, COALESCE_MS - 1);
    h = second.history;
    h = record(h, 'Le', { label: 'renamed Leg', tag: 'rename:t1' }, 2 * COALESCE_MS - 2).history;
    expect(second.id).toBe(first.id);
    expect(h.past).toHaveLength(1);
    expect(h.past[0]).toMatchObject({ state: 'S', label: 'renamed Leg' });
    // Pause trop longue, ou autre rang : nouvelle entrée.
    h = record(h, 'Leg', { label: 'later', tag: 'rename:t1' }, 10 * COALESCE_MS).history;
    h = record(h, 'x', { label: 'other', tag: 'rename:t2' }, 10 * COALESCE_MS + 1).history;
    expect(h.past).toHaveLength(3);
  });
});
