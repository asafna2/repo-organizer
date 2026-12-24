// Second fix round, restore: the sync backups (pinned and rolling) can be listed without their
// files and one restored into the local database through the import's restore code. A restore
// turns the sync off first, so no run merges the restored data away under the user; an unknown
// id or a damaged file changes nothing. Pinned backups keep the oldest for ever and the newest two
// (re-review N13), so the data from before the very first sync is always there.
import { describe, expect, it } from 'vitest';
import { setupGistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { meta, tag } from '../../../tests/support/sync-data';
import { createNoteStore } from '@/features/notes/note-store';
import { enableGistSync } from './gist-enable';
import { listSyncBackups, restoreSyncBackup } from './gist-restore';
import { loadGistState } from './gist-state-store';
import { disableGistSync, runGistSync } from './gist-sync';

const notes = (device: TestDevice) => createNoteStore(device.db, { meta: device.deps.meta });

describe('listSyncBackups', () => {
  it('lists pinned and rolling backups, newest first, without their files', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'Before sync');
    await enableGistSync(a.deps);
    const b = testDevice('device-b');
    await notes(b).save(1, 'Newer on B');
    b.clock.advance(60_000);
    await enableGistSync(b.deps);
    a.clock.advance(120_000);
    await runGistSync(a.deps);

    const list = await listSyncBackups(a.db);

    expect(list.map((entry) => entry.pinned)).toEqual([false, true]);
    expect(Object.keys(list[0] ?? {}).toSorted()).toEqual([
      'beforeRestore',
      'createdAt',
      'id',
      'pinned',
    ]);
    expect((list[0]?.createdAt ?? '') > (list[1]?.createdAt ?? '')).toBe(true);
  });
});

describe('restoreSyncBackup', () => {
  it('turns the sync off first, then puts back the data of the backup', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'Before sync');
    await enableGistSync(a.deps);
    await notes(a).save(1, 'Changed later');
    await notes(a).save(2, 'Added later');
    const [pinned] = await listSyncBackups(a.db);

    const restored = await restoreSyncBackup(a.deps, pinned?.id ?? '');

    expect(restored.success).toBe(true);
    expect((await loadGistState(a.db)).enabled).toBe(false);
    expect((await notes(a).get(1))?.body).toBe('Before sync');
    expect(await notes(a).get(2)).toBeNull();
    expect((await listSyncBackups(a.db)).map((entry) => entry.beforeRestore)).toEqual([
      true,
      false,
    ]);
  });

  it('changes nothing for an unknown id or a damaged file', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'Stays');
    await enableGistSync(a.deps);
    const [pinned] = await listSyncBackups(a.db);
    await a.db.gistBackups.update(pinned?.id ?? '', { file: { format: 'other' } as never });

    const unknown = await restoreSyncBackup(a.deps, 'missing');
    const damaged = await restoreSyncBackup(a.deps, pinned?.id ?? '');

    expect(unknown).toEqual({ success: false, error: 'errors.gist.backupNotFound' });
    expect(damaged).toEqual({ success: false, error: 'errors.gist.restoreFailed' });
    expect((await notes(a).get(1))?.body).toBe('Stays');
    expect((await loadGistState(a.db)).enabled).toBe(true);
  });
});

describe('pinned backups (re-review N13)', () => {
  it('keep the oldest for ever and the newest two', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    for (let round = 1; round <= 5; round += 1) {
      await notes(a).save(1, `Round ${String(round)}`);
      a.clock.advance(60_000);
      await enableGistSync(a.deps);
      await disableGistSync(a.db);
    }

    const pinned = (await a.db.gistBackups.orderBy('createdAt').toArray()).filter(
      (backup) => backup.pinned === true,
    );
    const bodies = pinned.map((backup) => backup.file.notes[0]?.body);

    expect(bodies).toEqual(['Round 1', 'Round 4', 'Round 5']);
  });
});

describe('backups of a device without user data (D62)', () => {
  it('takes none when the sync is turned on, nor before the first sync fills the device', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    await notes(a).save(1, 'On A');
    await enableGistSync(a.deps);
    const b = testDevice('device-b');
    await b.db.tags.put(tag('t-1', 'Gone', meta(0, 'device-b', true)));

    expect((await enableGistSync(b.deps)).status).toBe('synced');

    expect((await notes(b).get(1))?.body).toBe('On A');
    expect(await listSyncBackups(b.db)).toEqual([]);
  });

  it('still takes the pinned backup of a device that has data', async () => {
    setupGistServer();
    const a = testDevice('device-a');
    await a.db.tags.put(tag('t-1', 'Kept', meta(0, 'device-a')));

    await enableGistSync(a.deps);

    expect((await listSyncBackups(a.db)).map((backup) => backup.pinned)).toEqual([true]);
  });
});
