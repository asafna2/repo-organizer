// Fix round, through whole syncs of devices against the mock Gist server: an edit made during a
// sync keeps the other device's text as a conflict copy and is sent by the next run (code review
// H1, M3, M4, T4); a saved repository keeps its name in any order of syncs and reaches a new
// device (H2, T3); a record this build cannot read ends nothing and is written back (H4, T6); a
// device on its first sync never runs the tombstone cleanup (M1); an unexpected error ends the run
// in order (M5); a run takes at most one rolling backup and the pinned one stays (M6); two sync
// gists resolve to the oldest (M7).
import { describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupGistServer } from '../../../tests/support/gist-server';
import { gistData, gistText, writeAsOtherDevice } from '../../../tests/support/gist-payload-access';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { folder, item, meta } from '../../../tests/support/sync-data';
import { GIST_DESCRIPTION } from '@/features/github-api/gist-api';
import { createNoteStore } from '@/features/notes/note-store';
import { createSavedStore } from '@/features/saved/saved-store';
import { enableGistSync } from './gist-enable';
import { loadGistState } from './gist-state-store';
import { runGistSync, type GistSyncOutcome } from './gist-sync';

const DAY = 24 * 60 * 60_000;

function notes(device: TestDevice) {
  return createNoteStore(device.db, { meta: device.deps.meta });
}

function synced(outcome: GistSyncOutcome) {
  if (outcome.status !== 'synced') {
    throw new Error(`Expected a sync, got ${JSON.stringify(outcome)}`);
  }
  return outcome;
}

async function pair() {
  const server = setupGistServer();
  const a = testDevice('device-a');
  const b = testDevice('device-b');
  await notes(a).save(1, 'A1');
  synced(await enableGistSync(a.deps));
  synced(await enableGistSync(b.deps));
  // A pulls B's write once, so A1 is shown back and agreed (note-bases.ts).
  a.clock.advance(60_000);
  synced(await runGistSync(a.deps));
  return { server, a, b, id: server.ids()[0] ?? '' };
}

async function lastStampOf(device: TestDevice): Promise<string | null> {
  const entry = await device.db.meta.get('lastStamp');
  return entry?.key === 'lastStamp' ? entry.value : null;
}

async function sync(...devices: readonly TestDevice[]): Promise<void> {
  for (const device of devices) {
    device.clock.advance(60_000);
    synced(await runGistSync(device.deps));
  }
}

describe('an edit made while a sync runs (code review H1, M3, M4)', () => {
  it('sends an edit made during the push with the next run, and notes the stamp it read', async () => {
    const { server, a, b, id } = await pair();
    await notes(b).save(1, 'B1');
    await sync(b);
    // Something of A's own to send, so its run writes the gist.
    await notes(a).save(2, 'A also');
    const read = await lastStampOf(a);
    const patches = server.calls('PATCH /gists/:id');
    server.onRequest('PATCH /gists/:id', async (count) => {
      if (count === patches + 1) {
        await notes(a).save(1, 'A2');
      }
    });
    await sync(a);
    server.onRequest('PATCH /gists/:id', null);

    // N16 (M3): the mark is the stamp the merge read, so the debounce still sees the edit.
    expect((await loadGistState(a.db)).syncedStamp).toBe(read);
    expect(await lastStampOf(a)).not.toBe(read);
    await sync(b, a, b);
    const copies = [
      ...(await a.db.noteConflicts.toArray()),
      ...(await b.db.noteConflicts.toArray()),
    ];

    // A2 was written on top of B1, which A held by then: nothing to keep.
    expect((await notes(a).get(1))?.body).toBe('A2');
    expect((await notes(b).get(1))?.body).toBe('A2');
    expect(copies).toEqual([]);
    expect(gistData(server, id).notes.map((n) => n.body)).toEqual(['A2', 'A also']);
  });

  it('keeps the other text when a lost update of the whole gist drops this edit (N4)', async () => {
    const { server, a, b, id } = await pair();
    const before = gistData(server, id);
    await notes(a).save(1, 'A edit');
    await sync(a, a);
    // B never saw A's edit: its PATCH replaces the whole gist with its own older merge.
    b.clock.advance(5 * 60_000);
    await notes(b).save(1, 'B edit, newer');
    const bNote = await b.db.notes.get(1);
    writeAsOtherDevice(server, id, () => ({
      ...before,
      notes: bNote === undefined ? [] : [bNote],
    }));

    await sync(a);
    const copies = (await a.db.noteConflicts.toArray()).map((copy) => copy.body);

    expect((await notes(a).get(1))?.body).toBe('B edit, newer');
    expect(copies).toEqual(['A edit']);
  });

  it('keeps the other text when the edit lands between the read and the write', async () => {
    const { a, b } = await pair();
    await notes(b).save(1, 'B1');
    await sync(b);
    // The bases are read after the local read and before the local write: edit there.
    const read = a.db.gistNoteBases.toArray.bind(a.db.gistNoteBases);
    const editThenRead = async () => {
      a.clock.advance(120_000);
      await notes(a).save(1, 'A2');
      return read();
    };
    const spy = vi
      .spyOn(a.db.gistNoteBases, 'toArray')
      .mockImplementationOnce(editThenRead as unknown as typeof read);
    await sync(a);
    spy.mockRestore();
    await sync(b, a, b);
    const copies = [
      ...(await a.db.noteConflicts.toArray()),
      ...(await b.db.noteConflicts.toArray()),
    ];

    expect((await notes(b).get(1))?.body).toBe('A2');
    expect(copies.map((copy) => copy.body)).toEqual(['B1']);
  });
});

describe('stable part names (second fix round)', () => {
  it('keep one set of files after many pushes in a few minutes', async () => {
    const { server, a, id } = await pair();
    for (let i = 0; i < 40; i += 1) {
      await notes(a).save(1, `Edit ${String(i)}`);
      a.clock.advance(5_000);
      synced(await runGistSync(a.deps));
    }
    const metaFile = gistData(server, id);
    const files = [...(server.files(id)?.keys() ?? [])];

    expect(metaFile.notes.map((n) => n.body)).toEqual(['Edit 39']);
    expect(files).toHaveLength(11);
  });
});

describe('saved repositories (code review H2, T3)', () => {
  it('keep their name whatever the order of syncs, and reach a new device', async () => {
    const { server, a, b, id } = await pair();
    const savedOnly = { sources: { starred: false, owned: false }, starredAt: null };
    await a.db.repos.put(sampleRepo({ id: 31, fullName: 'example-org/kept', ...savedOnly }));
    await createSavedStore(a.db, { meta: a.deps.meta }).save({
      repoId: 31,
      nodeId: null,
      fullName: 'example-org/kept',
    });
    await sync(a, b, b, a);
    const c = testDevice('device-c');
    synced(await enableGistSync(c.deps));

    expect(gistText(server, id)).toContain('example-org/kept');
    expect((await c.db.savedRepos.get(31))?.fullName).toBe('example-org/kept');
  });
});

describe('a record this build cannot read (code review H4, T6)', () => {
  it('ends nothing on any device and is written back as it is', async () => {
    const { server, a, b, id } = await pair();
    const unreadable = { ...folder('f-new', 'Work', null, meta(1, 'device-x')), position: 'later' };
    writeAsOtherDevice(
      server,
      id,
      (data) => ({ ...data, folderItems: [item('f-new', 9, meta(1, 'device-x'))] }),
      { folders: [unreadable] },
    );

    await sync(a, b, a);
    const items = gistData(server, id).folderItems;

    expect(items.map((i) => [i.folderId, i.deletedAt])).toEqual([['f-new', null]]);
    expect(gistText(server, id)).toContain('"position":"later"');
    expect(await a.db.folderItems.count()).toBe(0);
    expect((await loadGistState(a.db)).skippedRecords).toBe(1);
  });
});

describe('the tombstone cleanup and a new device (code review M1)', () => {
  it('never runs on a device the gist does not know yet, so a deleted note stays deleted', async () => {
    const server = setupGistServer();
    const b = testDevice('device-b', 5);
    await notes(b).save(5, 'Old text on B');
    const a = testDevice('device-a');
    await notes(a).save(5, 'On A');
    synced(await enableGistSync(a.deps));
    a.clock.advance(10 * 60_000);
    await notes(a).save(5, '');
    await sync(a, a);
    b.clock.set(a.clock.now() + 100 * DAY);

    synced(await enableGistSync(b.deps));
    const [id = ''] = server.ids();

    expect(await notes(b).get(5)).toBeNull();
    expect(gistData(server, id).notes.map((n) => n.deletedAt !== null)).toEqual([true]);
  });
});

describe('an unexpected error (code review M5)', () => {
  it('ends the run with an error, never leaving it running', async () => {
    const { a } = await pair();
    vi.spyOn(a.db.gistNoteBases, 'toArray').mockRejectedValue(new Error('Broken'));

    const outcome = await runGistSync(a.deps);

    expect(outcome.status === 'failed' && outcome.error.messageKey).toBe('errors.gist.unexpected');
    expect((await loadGistState(a.db)).phase).toBe('error');
  });
});

describe('backups (code review M6, fix round decision 4)', () => {
  it('takes at most one rolling backup a run, and keeps the pinned one of the enable', async () => {
    const { server, a, b, id } = await pair();
    const rolling = async () =>
      (await a.db.gistBackups.toArray()).filter((backup) => backup.pinned !== true).length;
    // B writes first, so A's first attempt writes too; the race comes at A's check before its push.
    await notes(b).save(4, 'B, for the first attempt to write');
    await sync(b);
    const before = server.calls('GET /gists/:id');
    server.onRequest('GET /gists/:id', (count) => {
      if (count - before === 2) {
        writeAsOtherDevice(server, id, (data) => ({
          ...data,
          notes: [...data.notes, { ...data.notes[0], repoId: 100 + count, body: 'x' } as never],
        }));
      }
    });
    const start = await rolling();
    await notes(a).save(3, 'A has something to push');

    const raced = await runGistSync(a.deps);
    const afterRaced = await rolling();
    server.onRequest('GET /gists/:id', null);
    for (let i = 0; i < 5; i += 1) {
      await notes(b).save(2, `B ${String(i)}`);
      await sync(b, a);
    }
    const pinned = (await a.db.gistBackups.toArray()).filter((backup) => backup.pinned === true);

    expect(start).toBe(0);
    // N16 (M6): the raced run tried more than once and took exactly one rolling backup.
    expect(raced.status === 'synced' ? raced.attempts : 0).toBeGreaterThan(1);
    expect(afterRaced).toBe(1);
    expect(await rolling()).toBeLessThanOrEqual(3);
    expect(pinned).toHaveLength(1);
    expect(pinned[0]?.file.notes.map((n) => n.body)).toEqual(['A1']);
  });
});

describe('two sync gists on one account (code review M7)', () => {
  it('syncs with the oldest and counts the other', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'A1');
    synced(await enableGistSync(a.deps));
    const [oldest = ''] = server.ids();
    server.seed({
      description: GIST_DESCRIPTION,
      files: Object.fromEntries(server.files(oldest) ?? new Map<string, string>()),
    });
    const b = testDevice('device-b');

    synced(await enableGistSync(b.deps));
    const state = await loadGistState(b.db);

    expect(state.gistId).toBe(oldest);
    expect(state.duplicateGists).toBe(1);
  });
});
