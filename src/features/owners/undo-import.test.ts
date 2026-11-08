// T7.23 (FR-19, D47, PRD 3.7): undo of a whole import removes the stars it added (through the
// shared bucket), the saves it added and the folder memberships, and deletes the folder it
// created only while that folder is empty. Undo needs no pending star, the device that made the
// import, and a batch not undone yet. It resumes after a stopped worker; a refusal leaves the
// batch undoable again.
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createFolderStore } from '@/features/folders/folder-store';
import { WRITE_THROTTLE_KEY } from '@/features/github-api/write-throttle';
import type { ImportBatch } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import { folderItemFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import { listedOf, quiet, setupImportHarness } from '../../../tests/support/owner-import';
import { createImportBatchStore } from './import-batch-store';
import { runBatchStars } from './import-runner';
import { continueUndo, startUndo, undoBlockOf, undoingBatches, type UndoDeps } from './undo-import';

const testDb = setupTestDb();
const harness = setupImportHarness(testDb);
const OWNER = { kind: 'owner-folder' } as const;
const NONE = { kind: 'none' } as const;

function store() {
  return createImportBatchStore(testDb(), harness.deps());
}

function client() {
  return () => Promise.resolve(testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } }));
}

function undoDeps(overrides: Partial<UndoDeps> = {}): UndoDeps {
  return {
    db: testDb(),
    storeDeps: harness.deps(),
    store: store(),
    client: client(),
    throttle: harness.throttle(),
    clock: harness.deps().clock,
    storage: fakeBrowser.storage.local,
    logger: quiet,
    ...overrides,
  };
}

/** Repositories 1 and 2 starred and 3 saved into the owner's new folder, 4 saved alone. */
async function importDone(): Promise<ImportBatch> {
  harness.starEndpoint();
  const batch = await harness.confirm([
    { id: 1, action: 'star', target: OWNER },
    { id: 2, action: 'star', target: OWNER },
    { id: 3, action: 'save', target: OWNER },
    { id: 4, action: 'save', target: NONE },
  ]);
  const deps = {
    store: store(),
    client: client(),
    canWriteStars: () => Promise.resolve(true),
    throttle: harness.throttle(),
    clock: harness.deps().clock,
  };
  await runBatchStars(deps, batch, listedOf(1, 2, 3, 4));
  harness.clearLog();
  return (await store().get(batch.id)) ?? batch;
}

async function undone(batchId: string): Promise<ImportBatch> {
  const started = await startUndo(undoDeps(), batchId);
  if (!started.success) {
    throw new Error(`Expected an undo, got ${started.error}.`);
  }
  return started.data;
}

async function liveIn(table: 'savedRepos' | 'folderItems' | 'folders'): Promise<number> {
  return (await testDb()[table].toArray()).filter(isLive).length;
}

describe('undo of an owner import', () => {
  it('leaves no new star, no new save, no membership, and deletes the folder it created', async () => {
    const batch = await importDone();
    expect([await liveIn('savedRepos'), await liveIn('folderItems')]).toEqual([2, 3]);

    const started = await undone(batch.id);
    expect(await liveIn('savedRepos')).toBe(0);
    expect(await undoingBatches(fakeBrowser.storage.local)).toEqual([batch.id]);

    expect(await continueUndo(undoDeps(), started)).toEqual({ status: 'done' });

    expect(harness.requests().map((request) => `${request.method} ${request.name}`)).toEqual([
      'DELETE example-org/repo-1',
      'DELETE example-org/repo-2',
    ]);
    const rows = await testDb().repos.bulkGet([1, 2, 3, 4]);
    expect(rows.map((row) => [row?.sources.starred, row?.status])).toEqual([
      [false, 'gone'],
      [false, 'gone'],
      [false, 'gone'],
      [false, 'gone'],
    ]);
    expect([await liveIn('folderItems'), await liveIn('folders')]).toEqual([0, 0]);
    expect((await store().get(batch.id))?.undoneAt).not.toBeNull();
    expect(await undoingBatches(fakeBrowser.storage.local)).toEqual([]);
  });

  it('keeps the folder it created when the user put something else in it', async () => {
    const batch = await importDone();
    const folderId = batch.createdFolderIds[0] ?? '';
    await testDb().folderItems.put(folderItemFixture(folderId, 99));

    await continueUndo(undoDeps(), await undone(batch.id));

    expect(await testDb().folders.get(folderId)).toMatchObject({ deletedAt: null });
    expect(
      (await testDb().folderItems.toArray()).filter(isLive).map((item) => item.repoId),
    ).toEqual([99]);
  });

  // Data loss found in the user's testing (2026-11-08): the undo deleted the folder it created
  // together with the note the user had written in it. A folder with a note, or one the user
  // changed after the import, stays; only what the import added leaves it.
  it('keeps the folder it created when it has a note, and takes out only what it added', async () => {
    const batch = await importDone();
    const folderId = batch.createdFolderIds[0] ?? '';
    const noted = await createFolderStore(testDb(), harness.deps()).setDescription(
      folderId,
      'A summary of this owner.',
    );
    expect(noted.success).toBe(true);

    await continueUndo(undoDeps(), await undone(batch.id));

    expect(await testDb().folders.get(folderId)).toMatchObject({
      deletedAt: null,
      description: 'A summary of this owner.',
    });
    expect([await liveIn('savedRepos'), await liveIn('folderItems')]).toEqual([0, 0]);
    expect((await store().get(batch.id))?.undoneAt).not.toBeNull();
  });

  it('keeps the folder it created when the user renamed it after the import', async () => {
    const batch = await importDone();
    const folderId = batch.createdFolderIds[0] ?? '';
    expect(
      (await createFolderStore(testDb(), harness.deps()).rename(folderId, 'Kept')).success,
    ).toBe(true);

    await continueUndo(undoDeps(), await undone(batch.id));

    expect(await testDb().folders.get(folderId)).toMatchObject({ deletedAt: null, name: 'Kept' });
    expect(await liveIn('folderItems')).toBe(0);
  });

  it('refuses while a star is pending, once undone, on another device and for no batch', async () => {
    harness.starEndpoint();
    const pending = await harness.confirm([{ id: 1, action: 'star', target: NONE }]);
    const done = await importDone();
    const other = { ...done, id: 'other-device', originDeviceId: 'device-b' };
    await testDb().importBatches.put(other);

    expect(await startUndo(undoDeps(), pending.id)).toEqual({
      success: false,
      error: 'errors.ownerImport.pending',
    });
    expect(await startUndo(undoDeps(), 'other-device')).toEqual({
      success: false,
      error: 'errors.ownerImport.otherDevice',
    });
    expect(await startUndo(undoDeps(), 'missing')).toEqual({
      success: false,
      error: 'errors.ownerImport.batchNotFound',
    });
    await continueUndo(undoDeps(), await undone(done.id));
    expect(await startUndo(undoDeps(), done.id)).toEqual({
      success: false,
      error: 'errors.ownerImport.undone',
    });
    expect(undoBlockOf(other, 'device-test', false)).toBe('errors.ownerImport.otherDevice');
  });

  it('waits for a slot of the bucket, and goes on where it stopped', async () => {
    const batch = await importDone();
    const now = harness.deps().clock.now();
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants: [], pausedUntil: now + 60_000, strikes: 1 },
    });
    const started = await undone(batch.id);

    expect(await continueUndo(undoDeps(), started)).toEqual({
      status: 'waiting',
      retryAt: now + 60_000,
    });
    expect(harness.requests()).toEqual([]);

    harness.deps().clock.advance(60_000);
    expect(await continueUndo(undoDeps(), started)).toEqual({ status: 'done' });
    expect(harness.requests()).toHaveLength(2);
  });

  it('stops at a revoked token, and the batch can be undone again later', async () => {
    const batch = await importDone();
    harness.starEndpoint({ 'DELETE example-org/repo-1': 401 });

    expect(await continueUndo(undoDeps(), await undone(batch.id))).toEqual({
      status: 'stopped',
      messageKey: 'errors.github.auth',
    });
    const stopped = await store().get(batch.id);
    expect(stopped?.undoneAt).toBeNull();
    expect(await undoingBatches(fakeBrowser.storage.local)).toEqual([]);

    harness.starEndpoint();
    expect(await continueUndo(undoDeps(), await undone(batch.id))).toEqual({ status: 'done' });
  });

  it('leaves the undo open when GitHub refuses one star, so it can be tried again', async () => {
    const batch = await importDone();
    harness.starEndpoint({ 'DELETE example-org/repo-1': 500 });

    expect(await continueUndo(undoDeps(), await undone(batch.id))).toEqual({
      status: 'stopped',
      messageKey: 'errors.ownerImport.undoIncomplete',
    });

    expect(await testDb().repos.get(1)).toMatchObject({ sources: { starred: true } });
    expect(await testDb().repos.get(2)).toMatchObject({ sources: { starred: false } });
    expect((await store().get(batch.id))?.undoneAt).toBeNull();
    expect(await testDb().folders.get(batch.createdFolderIds[0] ?? '')).toMatchObject({
      deletedAt: null,
    });
  });
});
