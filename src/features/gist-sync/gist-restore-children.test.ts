// Follow-up review F-1: a restore never ends a folder or tag of this device while another
// device has a live item under it (a subfolder, a membership, a link, a tagging), so the merge
// never ends those items on every device. Through whole syncs with two devices.
import { describe, expect, it } from 'vitest';
import { setupGistServer } from '../../../tests/support/gist-server';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { folder, item, link, meta, tag, tagging } from '../../../tests/support/sync-data';
import { createFolderStore } from '@/features/folders/folder-store';
import { createNoteStore } from '@/features/notes/note-store';
import { enableGistSync } from './gist-enable';
import { listSyncBackups, restoreSyncBackup } from './gist-restore';
import { runGistSync, type GistSyncOutcome } from './gist-sync';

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

async function pairWithBackup() {
  setupGistServer();
  const a = testDevice('device-a');
  const b = testDevice('device-b');
  // D62: a device without user data takes no pinned backup; this one has a note to back up.
  await createNoteStore(a.db, { meta: a.deps.meta }).save(99, 'Before the sync');
  synced(await enableGistSync(a.deps));
  synced(await enableGistSync(b.deps));
  const [pinned] = (await listSyncBackups(a.db)).filter((backup) => backup.pinned);
  return { a, b, backupId: pinned?.id ?? '' };
}

async function restoreAndResync(a: TestDevice, b: TestDevice, backupId: string): Promise<void> {
  a.clock.advance(60_000);
  expect((await restoreSyncBackup(a.deps, backupId)).success).toBe(true);
  a.clock.advance(60_000);
  synced(await enableGistSync(a.deps));
  await sync(b, a, b);
}

const live = <T extends { readonly deletedAt: string | null }>(records: readonly T[]) =>
  records.filter((record) => record.deletedAt === null);

describe('a restore and the items other devices put inside (F-1)', () => {
  it('keeps a folder of this device alive while it holds another device’s items', async () => {
    const { a, b, backupId } = await pairWithBackup();
    const created = await createFolderStore(a.db, { meta: a.deps.meta }).create({ name: 'F on A' });
    const folderId = created.success ? created.data.id : '';
    await sync(a, b);
    await b.db.folders.put(folder('s-b', 'S on B', folderId, meta(30, 'device-b')));
    await b.db.folderItems.put(item(folderId, 42, meta(30, 'device-b')));
    await b.db.links.put(
      link('l-b', { folderId }, 'https://example.com/from-b', meta(30, 'device-b')),
    );
    await sync(b, a);

    await restoreAndResync(a, b, backupId);

    for (const device of [a, b]) {
      expect(
        live(await device.db.folders.toArray())
          .map((f) => f.id)
          .toSorted(),
      ).toEqual([folderId, 's-b'].toSorted());
      expect((await device.db.folders.get('s-b'))?.parentId).toBe(folderId);
      expect(live(await device.db.folderItems.toArray())).toHaveLength(1);
      expect((await device.db.links.get('l-b'))?.deletedAt).toBeNull();
    }
  });

  it('keeps a tag of this device alive while another device’s tagging uses it', async () => {
    const { a, b, backupId } = await pairWithBackup();
    await a.db.tags.put(tag('t-a', 'Later', meta(20, 'device-a')));
    await sync(a, b);
    await b.db.repoTags.put(tagging(42, 't-a', meta(30, 'device-b')));
    await sync(b, a);

    await restoreAndResync(a, b, backupId);

    for (const device of [a, b]) {
      expect((await device.db.tags.get('t-a'))?.deletedAt).toBeNull();
      expect(live(await device.db.repoTags.toArray())).toHaveLength(1);
    }
  });
});
