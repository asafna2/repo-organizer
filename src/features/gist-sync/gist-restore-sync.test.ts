// Third fix round (re-review 2, M-3; R3-11 to R3-13): a restore with two devices. Device A
// restores a backup while B goes on editing; when A turns the sync on again, the restored data
// reaches B and B's later edits stay, on both devices. The data from before the restore is kept
// in a backup of its own, and the conflict copies stay.
import { describe, expect, it } from 'vitest';
import { setupGistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { at, batch, folder, meta, tag, tagging } from '../../../tests/support/sync-data';
import { readExportFile } from '@/features/export-import/export';
import { validateExportFile } from '@/features/export-import/export-file-schema';
import { createFolderStore } from '@/features/folders/folder-store';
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
    await a.db.folders.put(folder('f-r', 'Before', null, meta(1, 'device-a')));
    synced(await enableGistSync(a.deps));
    synced(await enableGistSync(b.deps));
    await notes(a).save(1, 'Edited after the backup');
    await a.db.folders.put(folder('f-r', 'After', null, meta(5, 'device-a')));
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
      expect((await device.db.folders.get('f-r'))?.name).toBe('Before');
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

describe('what a restore ends (round 3 review M3-2)', () => {
  it('keeps an item another device added after the backup, and ends this device own', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    const b = testDevice('device-b');
    // D62: a device without user data takes no pinned backup; this one has a note to back up.
    await notes(a).save(99, 'Before the sync');
    synced(await enableGistSync(a.deps));
    synced(await enableGistSync(b.deps));
    const [pinned] = (await listSyncBackups(a.db)).filter((backup) => backup.pinned);
    await createFolderStore(b.db, { meta: b.deps.meta }).create({ name: 'Added on B' });
    await createFolderStore(a.db, { meta: a.deps.meta }).create({ name: 'Added on A' });
    await sync(b, a);

    a.clock.advance(60_000);
    expect((await restoreSyncBackup(a.deps, pinned?.id ?? '')).success).toBe(true);
    a.clock.advance(60_000);
    synced(await enableGistSync(a.deps));
    await sync(b, a);

    for (const device of [a, b]) {
      const live = (await device.db.folders.toArray()).filter((f) => f.deletedAt === null);
      expect(live.map((f) => f.name)).toEqual(['Added on B']);
    }
  });
});

describe('what a restore restamps (R3-12)', () => {
  it('leaves a record it does not change, so an edit made elsewhere meanwhile stays', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    const b = testDevice('device-b');
    await a.db.folders.put(folder('f-1', 'Work', null, meta(1, 'device-a')));
    await notes(a).save(1, 'Before the sync');
    synced(await enableGistSync(a.deps));
    synced(await enableGistSync(b.deps));
    await notes(a).save(1, 'Changed on A');
    await sync(a, b);
    await createFolderStore(b.db, { meta: b.deps.meta }).rename('f-1', 'Renamed on B');
    await sync(b);
    const [pinned] = (await listSyncBackups(a.db)).filter((backup) => backup.pinned);

    a.clock.set(b.clock.now() + 10 * 60_000);
    expect((await restoreSyncBackup(a.deps, pinned?.id ?? '')).success).toBe(true);
    a.clock.advance(60_000);
    synced(await enableGistSync(a.deps));
    await sync(b);

    for (const device of [a, b]) {
      expect((await device.db.folders.get('f-1'))?.name).toBe('Renamed on B');
      expect(await bodyOf(device, 1)).toBe('Before the sync');
    }
  });

  it('never restamps import batches, survives a tag name held by another id, and exports', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    const own = batch('b-1', 'device-a', meta(1, 'device-a'));
    await a.db.importBatches.put(own);
    await a.db.tags.put(tag('t-1', 'React', meta(1, 'device-a')));
    synced(await enableGistSync(a.deps));
    // A batch another device moved on since the backup: a restore leaves it as it is now.
    const later = { ...own, ...meta(2, 'device-b'), ownerLogin: 'example-org-2' };
    await a.db.importBatches.put(later);
    await a.db.tags.delete('t-1');
    await a.db.tags.put(tag('t-2', 'react', meta(2, 'device-a')));
    await a.db.repoTags.put(tagging(7, 't-2', meta(2, 'device-a')));
    const [pinned] = await listSyncBackups(a.db);

    a.clock.advance(60_000);
    expect((await restoreSyncBackup(a.deps, pinned?.id ?? '')).success).toBe(true);
    const exported = await readExportFile(a.db, { exportedAt: at(99), appVersion: '0.1.0' });

    expect(await a.db.importBatches.get('b-1')).toEqual(later);
    expect((await a.db.tags.toArray()).map((t) => t.id)).toEqual(['t-1']);
    expect(await a.db.repoTags.count()).toBe(0);
    expect(exported.success && validateExportFile(exported.data).success).toBe(true);
  });
});
