// T8.05 (PRD 3.7): conflict copies live in `noteConflicts` (version 8), device state only. The
// sync records them in its own transaction, once per lost version; the screen lists them and
// ends each one: keep the current note, or write the copy or a merged text as the note (an
// ordinary stamped edit, which the next sync spreads).
import { describe, expect, it } from 'vitest';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { at, meta, note } from '../../../tests/support/sync-data';
import { idSequence, testStoreDeps } from '../../../tests/support/user-data';
import { createNoteConflictStore, recordLostNotes } from './note-conflicts-store';
import type { LostNote } from './note-conflicts';

const testDb = setupTestDb();

const LOST: LostNote = {
  repoId: 1,
  body: 'Edited here',
  lost: { updatedAt: at(3), deviceId: 'device-a' },
  won: { updatedAt: at(4), deviceId: 'device-b' },
};

describe('recordLostNotes', () => {
  it('keeps each lost version once, newest detection first', async () => {
    const db = testDb();
    const newId = idSequence('conflict');

    await recordLostNotes(db, [LOST], at(5), newId);
    await recordLostNotes(db, [LOST, { ...LOST, repoId: 2 }], at(6), newId);
    const list = await createNoteConflictStore(db, testStoreDeps(db)).list();

    expect(list.map((c) => [c.id, c.repoId, c.detectedAt])).toEqual([
      ['conflict-2', 2, at(6)],
      ['conflict-1', 1, at(5)],
    ]);
  });
});

describe('the conflict store', () => {
  async function seeded() {
    const db = testDb();
    await db.notes.put(note(1, 'Edited there', meta(4, 'device-b')));
    await recordLostNotes(db, [LOST], at(5), idSequence('conflict'));
    const deps = testStoreDeps(db);
    deps.clock.set(Date.parse(at(10)));
    return { db, store: createNoteConflictStore(db, deps) };
  }

  it('keeps the current note and drops the copy', async () => {
    const { db, store } = await seeded();

    const result = await store.resolve('conflict-1', { kind: 'keep-current' });

    expect(result.success).toBe(true);
    expect((await db.notes.get(1))?.body).toBe('Edited there');
    expect(await store.count()).toBe(0);
  });

  it('writes the copy as the note, with a stamp of this device', async () => {
    const { db, store } = await seeded();

    const result = await store.resolve('conflict-1', { kind: 'use-copy' });
    const stored = await db.notes.get(1);

    expect(result.success && result.data?.body).toBe('Edited here');
    expect(stored?.body).toBe('Edited here');
    expect(stored?.deviceId).toBe('device-test');
    expect(Date.parse(stored?.updatedAt ?? '')).toBeGreaterThan(Date.parse(at(4)));
    expect(await store.count()).toBe(0);
  });

  it('writes a merged text, refuses one over the limit, and says when the copy is gone', async () => {
    const { db, store } = await seeded();

    const tooLong = await store.resolve('conflict-1', {
      kind: 'use-text',
      body: 'x'.repeat(20_001),
    });
    const merged = await store.resolve('conflict-1', { kind: 'use-text', body: 'Both texts' });
    const gone = await store.resolve('conflict-1', { kind: 'keep-current' });

    expect(tooLong.success ? null : tooLong.error.code).toBe('too-long');
    expect(merged.success).toBe(true);
    expect((await db.notes.get(1))?.body).toBe('Both texts');
    expect(gone.success ? null : gone.error.messageKey).toBe('errors.gist.conflictNotFound');
  });
});
