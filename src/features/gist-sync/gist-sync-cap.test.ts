// Third fix round (re-review 2, M-2; R3-14): when a note's new conflict copy would pass the cap,
// only that note waits. Its local text stays, the gist keeps the pulled version of it, the
// repository is listed in the state, and every other change of the run goes through. Once the
// user resolves a copy, the next run settles the note.
import { describe, expect, it } from 'vitest';
import { setupGistServer } from '../../../tests/support/gist-server';
import { gistData, writeAsOtherDevice } from '../../../tests/support/gist-payload-access';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { at } from '../../../tests/support/sync-data';
import { idSequence } from '../../../tests/support/user-data';
import { createFolderStore } from '@/features/folders/folder-store';
import { createNoteStore } from '@/features/notes/note-store';
import { enableGistSync } from './gist-enable';
import { MAX_VECTOR_COUNT } from './gist-schemas';
import { loadGistState } from './gist-state-store';
import { runGistSync, type GistSyncOutcome } from './gist-sync';
import { MAX_CONFLICTS_PER_REPO, recordLostNotes } from './note-conflicts-store';

const notes = (device: TestDevice) => createNoteStore(device.db, { meta: device.deps.meta });

function synced(outcome: GistSyncOutcome) {
  if (outcome.status !== 'synced') {
    throw new Error(`Expected a sync, got ${JSON.stringify(outcome)}`);
  }
  return outcome;
}

async function sync(...devices: readonly TestDevice[]): Promise<void> {
  for (const device of devices) {
    device.clock.advance(60_000);
    synced(await runGistSync(device.deps));
  }
}

async function fillCopies(device: TestDevice, repoId: number): Promise<void> {
  const newId = idSequence('copy');
  for (let i = 0; i < MAX_CONFLICTS_PER_REPO; i += 1) {
    const stamp = { updatedAt: at(i), deviceId: 'device-x' };
    await recordLostNotes(
      device.db,
      [{ repoId, body: `Copy ${String(i)}`, lost: stamp, won: stamp }],
      at(10 + i),
      newId,
    );
  }
}

describe('a note at the conflict cap (re-review 2, M-2)', () => {
  it('waits alone: its text stays, the gist keeps its version, the rest syncs', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    const b = testDevice('device-b');
    await notes(a).save(1, 'Agreed');
    synced(await enableGistSync(a.deps));
    synced(await enableGistSync(b.deps));
    await sync(a, b);
    await fillCopies(a, 1);
    await notes(a).save(1, 'A side');
    await notes(b).save(1, 'B side');
    await createFolderStore(b.db, { meta: b.deps.meta }).create({ name: 'From B' });
    await sync(b);

    a.clock.advance(60_000);
    const outcome = await runGistSync(a.deps);
    const id = server.ids()[0] ?? '';

    expect(outcome.status).toBe('synced');
    expect((await a.db.notes.get(1))?.body).toBe('A side');
    expect(gistData(server, id).notes.find((n) => n.repoId === 1)?.body).toBe('B side');
    expect((await a.db.folders.toArray()).map((f) => f.name)).toContain('From B');
    expect(await a.db.noteConflicts.count()).toBe(MAX_CONFLICTS_PER_REPO);
    expect(await loadGistState(a.db)).toMatchObject({ waitingNotes: [1] });

    await a.db.noteConflicts.where('repoId').equals(1).limit(1).delete();
    await sync(a, b);

    expect((await a.db.notes.get(1))?.body).toBe((await b.db.notes.get(1))?.body);
    expect(await loadGistState(a.db)).toMatchObject({ waitingNotes: [] });
    const texts = [
      (await a.db.notes.get(1))?.body,
      ...(await a.db.noteConflicts.toArray()).map((copy) => copy.body),
    ];
    expect(texts).toEqual(expect.arrayContaining(['A side', 'B side']));
  });
});

describe('a note whose vector cannot be written (round 3 review, LOW c)', () => {
  it('waits alone, and the rest of the run still syncs', async () => {
    const server = setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'Agreed');
    synced(await enableGistSync(a.deps));
    const id = server.ids()[0] ?? '';
    // A broken or hostile writer puts this device's counter at its maximum.
    writeAsOtherDevice(
      server,
      id,
      (data) => data,
      {},
      new Map([[1, { 'device-a': MAX_VECTOR_COUNT }]]),
    );
    await notes(a).save(1, 'A edit');
    await createFolderStore(a.db, { meta: a.deps.meta }).create({ name: 'Also from A' });

    a.clock.advance(60_000);
    const outcome = await runGistSync(a.deps);

    expect(outcome.status).toBe('synced');
    expect((await a.db.notes.get(1))?.body).toBe('A edit');
    expect(gistData(server, id).notes.map((n) => n.body)).toEqual(['Agreed']);
    expect(gistData(server, id).folders.map((f) => f.name)).toEqual(['Also from A']);
    // Follow-up review F-4: its own reason, not the copy cap.
    expect(await loadGistState(a.db)).toMatchObject({ waitingNotes: [], unwritableNotes: [1] });
  });
});
