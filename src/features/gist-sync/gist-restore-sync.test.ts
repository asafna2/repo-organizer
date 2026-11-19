// Third fix round (re-review 2, M-3; R3-11 to R3-13): a restore with two devices. Device A
// restores a backup while B goes on editing; when A turns the sync on again, the restored data
// reaches B and B's later edits stay, on both devices. The data from before the restore is kept
// in a backup of its own, and the conflict copies stay.
import { describe, expect, it } from 'vitest';
import { setupGistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { at } from '../../../tests/support/sync-data';
import { createNoteStore } from '@/features/notes/note-store';
import { enableGistSync } from './gist-enable';
import { listSyncBackups, restoreSyncBackup } from './gist-restore';
import { runGistSync, type GistSyncOutcome } from './gist-sync';
import { recordLostNotes } from './note-conflicts-store';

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

async function bodyOf(device: TestDevice, repoId: number): Promise<string | null> {
  const note = await device.db.notes.get(repoId);
  return note === undefined || note.deletedAt !== null ? null : note.body;
}

describe('a restore with two devices (R3-13)', () => {
  it('reaches the other device when the sync is on again, and keeps its later edits', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    const b = testDevice('device-b');
    await notes(a).save(1, 'Before the sync');
    await notes(a).save(2, 'Note 2');
    synced(await enableGistSync(a.deps));
    synced(await enableGistSync(b.deps));
    await notes(a).save(1, 'Edited after the backup');
    await sync(a, b);
    const [pinned] = (await listSyncBackups(a.db)).filter((backup) => backup.pinned);

    a.clock.advance(60_000);
    expect((await restoreSyncBackup(a.deps, pinned?.id ?? '')).success).toBe(true);
    b.clock.advance(120_000);
    await notes(b).save(2, 'B edit after the restore');
    await notes(b).save(3, 'B new note after the restore');
    await sync(b);
    a.clock.advance(180_000);
    synced(await enableGistSync(a.deps));
    await sync(b, a);

    for (const device of [a, b]) {
      expect(await bodyOf(device, 1)).toBe('Before the sync');
      expect(await bodyOf(device, 2)).toBe('B edit after the restore');
      expect(await bodyOf(device, 3)).toBe('B new note after the restore');
    }
  });

  it('keeps the data from before the restore in a backup, and the conflict copies', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'Before the sync');
    synced(await enableGistSync(a.deps));
    await notes(a).save(1, 'Never synced');
    const stamp = { updatedAt: at(1), deviceId: 'device-b' };
    await recordLostNotes(a.db, [{ repoId: 1, body: 'A copy', lost: stamp, won: stamp }], at(2));
    const [pinned] = await listSyncBackups(a.db);

    a.clock.advance(60_000);
    expect((await restoreSyncBackup(a.deps, pinned?.id ?? '')).success).toBe(true);
    const kept = await a.db.gistBackups.toArray();

    expect(await bodyOf(a, 1)).toBe('Before the sync');
    expect(kept.some((backup) => backup.file.notes.some((n) => n.body === 'Never synced'))).toBe(
      true,
    );
    expect((await a.db.noteConflicts.toArray()).map((copy) => copy.body)).toEqual(['A copy']);
  });
});
