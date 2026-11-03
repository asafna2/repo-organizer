// Security review M3: a compromised github.com renderer can overwrite any note through the panel
// messages. Every note edit made on a github.com page keeps, per repository, the body from before
// the run of such edits: later edits of the same run leave it alone, an edit anywhere else (the
// dashboard, an import, a sync) ends the run. The version lives 14 days in IndexedDB (never in
// storage.local), is never exported or synced, and the dashboard can bring it back.
import { describe, expect, it } from 'vitest';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { manualClock } from '@/shared/time/clock';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testStoreDeps } from '../../../tests/support/user-data';
import { createNoteStore } from './note-store';
import { NOTE_VERSION_TTL_MS, createNoteVersionStore } from './note-versions';

const getDb = setupTestDb();
const NOW = Date.parse('2026-11-03T10:00:00Z');

function stores(db: RepoOrganizerDb) {
  const clock = manualClock(NOW);
  const deps = testStoreDeps(db, 'v');
  return {
    clock,
    notes: createNoteStore(db, deps),
    versions: createNoteVersionStore(db, { ...deps, clock }),
  };
}

describe('saveFromPage', () => {
  it('keeps the note from before the first edit on a page, through the later ones', async () => {
    const db = getDb();
    const { notes, versions } = stores(db);
    await notes.save(1, 'Original note');

    await versions.saveFromPage(1, 'x');
    await versions.saveFromPage(1, 'y');

    expect((await notes.get(1))?.body).toBe('y');
    expect(await versions.get(1)).toMatchObject({
      repoId: 1,
      body: 'Original note',
      savedAt: new Date(NOW).toISOString(),
    });
  });

  it('starts a new run once the note changed anywhere else', async () => {
    const db = getDb();
    const { notes, versions } = stores(db);
    await notes.save(1, 'Original note');
    await versions.saveFromPage(1, 'x');

    await notes.save(1, 'Written in the dashboard');
    await versions.saveFromPage(1, 'y');

    expect(await versions.get(1)).toMatchObject({ body: 'Written in the dashboard' });
  });

  it('keeps the earlier body when two edits from a page arrive at once', async () => {
    const db = getDb();
    const { notes, versions } = stores(db);
    await notes.save(1, 'Original note');

    await Promise.all([versions.saveFromPage(1, 'x'), versions.saveFromPage(1, 'y')]);
    await versions.saveFromPage(1, 'z');

    expect(await versions.get(1)).toMatchObject({ body: 'Original note' });
  });

  it('keeps nothing when there was no note, or the body did not change', async () => {
    const db = getDb();
    const { notes, versions } = stores(db);
    await notes.save(2, 'Same');

    await versions.saveFromPage(1, 'A first note');
    await versions.saveFromPage(2, 'Same');

    expect(await db.noteVersions.count()).toBe(0);
  });

  it('refuses a note over the limit and keeps nothing', async () => {
    const db = getDb();
    const { notes, versions } = stores(db);
    await notes.save(1, 'Original note');

    expect(await versions.saveFromPage(1, 'n'.repeat(20_001))).toMatchObject({
      success: false,
      error: { code: 'too-long' },
    });
    expect(await db.noteVersions.count()).toBe(0);
  });
});

describe('the 14 days of a version', () => {
  it('forgets a version after 14 days, and a later edit keeps the body from before it', async () => {
    const db = getDb();
    const { clock, notes, versions } = stores(db);
    await notes.save(1, 'Original note');
    await versions.saveFromPage(1, 'x');

    clock.advance(NOTE_VERSION_TTL_MS + 1);
    expect(await versions.get(1)).toBeNull();

    await versions.saveFromPage(1, 'y');
    expect(await versions.get(1)).toMatchObject({ body: 'x' });
  });

  it('prunes every version older than 14 days', async () => {
    const db = getDb();
    const { clock, notes, versions } = stores(db);
    await notes.save(1, 'One');
    await notes.save(2, 'Two');
    await versions.saveFromPage(1, 'x');
    clock.advance(NOTE_VERSION_TTL_MS - 1000);
    await versions.saveFromPage(2, 'y');

    clock.advance(2000);
    await versions.prune();

    expect(await db.noteVersions.toArray()).toMatchObject([{ repoId: 2, body: 'Two' }]);
  });
});

describe('restore', () => {
  it('brings the version back and keeps the replaced body as the version, for an undo', async () => {
    const db = getDb();
    const { notes, versions } = stores(db);
    await notes.save(1, 'Original note');
    await versions.saveFromPage(1, 'Overwritten');

    expect(await versions.restore(1)).toMatchObject({
      success: true,
      data: { repoId: 1, body: 'Original note' },
    });
    expect((await notes.get(1))?.body).toBe('Original note');
    expect(await versions.get(1)).toMatchObject({ body: 'Overwritten' });
  });

  it('refuses without a version', async () => {
    const db = getDb();
    const { versions } = stores(db);

    expect(await versions.restore(1)).toEqual({
      success: false,
      error: { code: 'no-version', messageKey: 'errors.notes.noPreviousVersion' },
    });
  });
});
