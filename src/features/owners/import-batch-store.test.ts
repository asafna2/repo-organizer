// T7.23 (FR-19, PRD 3.3, 3.7): confirming an import writes, in one transaction, the folder named
// after the owner when the plan creates it, the batch with an item per repository, and each save
// with its row and membership. A star leaves nothing local until GitHub starred it: then its row,
// its membership and its done item are written together.
import { describe, expect, it } from 'vitest';
import { createSavedStore } from '@/features/saved/saved-store';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  listedOf,
  ownerRepo,
  planOrThrow,
  setupImportHarness,
} from '../../../tests/support/owner-import';
import { TEST_DEVICE } from '../../../tests/support/user-data';
import { createImportBatchStore } from './import-batch-store';

const testDb = setupTestDb();
const harness = setupImportHarness(testDb);
const OWNER = { kind: 'owner-folder' } as const;
const NONE = { kind: 'none' } as const;

function store() {
  return createImportBatchStore(testDb(), harness.deps());
}

describe('the import batch store', () => {
  it('confirms a plan: the owner folder, the batch and the saves at once, the stars pending', async () => {
    const batch = await harness.confirm([
      { id: 1, action: 'star', target: OWNER },
      { id: 2, action: 'save', target: OWNER },
      { id: 3, action: 'save', target: NONE },
    ]);
    const db = testDb();

    const [folder] = await db.folders.toArray();
    expect(folder).toMatchObject({ name: 'example-org', parentId: null, deletedAt: null });
    expect(batch).toMatchObject({
      ownerLogin: 'example-org',
      originDeviceId: TEST_DEVICE,
      createdFolderIds: [folder?.id],
      undoneAt: null,
      items: [
        { repoId: 1, action: 'star', folderId: folder?.id, status: 'pending' },
        { repoId: 2, action: 'save', folderId: folder?.id, status: 'done' },
        { repoId: 3, action: 'save', folderId: null, status: 'done' },
      ],
    });
    expect(await db.importBatches.get(batch.id)).toEqual(batch);
    expect(await db.savedRepos.get(2)).toMatchObject({ importBatchId: batch.id, deletedAt: null });
    expect(await db.repos.get(2)).toMatchObject({
      fullName: 'example-org/repo-2',
      status: 'active',
      sources: { starred: false, owned: false },
    });
    expect(await db.repos.get(1)).toBeUndefined();
    expect((await db.folderItems.toArray()).map((item) => item.repoId)).toEqual([2]);
  });

  it('reuses the top-level folder named after the owner and does not list it as created', async () => {
    await testDb().folders.put(folderFixture('mine', { name: 'example-org' }));
    const plan = planOrThrow([{ id: 1, action: 'save', target: OWNER }], listedOf(1));

    const created = await store().create({
      ...plan,
      ownerFolder: { name: 'example-org', existingId: 'mine' },
    });

    expect(created.success && created.data.createdFolderIds).toEqual([]);
    expect(created.success && created.data.items[0]?.folderId).toBe('mine');
    expect(await testDb().folders.count()).toBe(1);
  });

  it('skips a repository that entered the library since the plan', async () => {
    const plan = planOrThrow(
      [
        { id: 1, action: 'save', target: NONE },
        { id: 2, action: 'star', target: NONE },
      ],
      listedOf(1, 2),
    );
    await testDb().repos.put(storedRepo(1, { fullName: 'example-org/repo-1' }));
    await createSavedStore(testDb(), harness.deps()).save({
      repoId: 2,
      nodeId: null,
      fullName: 'example-org/repo-2',
    });

    const created = await store().create(plan);

    expect(created.success && created.data.items.map((item) => item.status)).toEqual([
      'skipped',
      'skipped',
    ]);
    expect(await testDb().savedRepos.get(1)).toBeUndefined();
  });

  it('records a star: the starred row, its membership and the done item together', async () => {
    const batch = await harness.confirm([{ id: 1, action: 'star', target: OWNER }]);
    harness.deps().clock.advance(5000);

    const recorded = await store().recordStarred(batch.id, ownerRepo(1));

    expect(recorded.success && recorded.data.items[0]?.status).toBe('done');
    expect(await testDb().repos.get(1)).toMatchObject({
      status: 'active',
      sources: { starred: true, owned: false },
      starredAt: new Date(harness.deps().clock.now()).toISOString(),
    });
    expect(await testDb().folderItems.get([batch.createdFolderIds[0] ?? '', 1])).toMatchObject({
      deletedAt: null,
    });
  });

  it('lists the batches of this device that wait for stars, oldest first', async () => {
    const first = await harness.confirm([{ id: 1, action: 'star', target: NONE }]);
    await harness.confirm([{ id: 2, action: 'save', target: NONE }]);
    const third = await harness.confirm([{ id: 3, action: 'star', target: NONE }]);
    await testDb().importBatches.put({
      ...third,
      id: 'other',
      originDeviceId: 'device-b',
      createdAt: '2026-11-04T00:00:00.000Z',
    });

    expect((await store().withPending()).map((batch) => batch.id)).toEqual([first.id, third.id]);

    await store().setStatus(first.id, [1], 'failed');
    await store().markUndone(third.id);
    expect(await store().withPending()).toEqual([]);
    expect(await store().get(first.id)).toMatchObject({ items: [{ status: 'failed' }] });
    expect((await store().latestOf('Example-Org'))?.id).toBe('other');
    expect(await store().deviceId()).toBe(TEST_DEVICE);
  });
});
