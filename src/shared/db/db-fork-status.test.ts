import type { Table } from 'dexie';
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { RepoOrganizerDb } from './db';
import { DB_VERSIONS, forkStatusRecordSchema } from './schema';

// Version 7 (round 3, the user's item 17; T11.06 brought forward): `forkStatus`, how each of the
// viewer's own forks stands against its upstream. GitHub-derived like the Lists snapshot: no
// SyncMeta, never exported or synced. The user has real data, so the migration from version 6
// must keep every row of every table.

const testDb = setupTestDb();

const SYNC_META = { updatedAt: '2026-11-03T09:30:00.000Z', deletedAt: null, deviceId: 'device-1' };

function indexPaths(table: Table): readonly string[] {
  return table.schema.indexes
    .map(({ keyPath }) => (typeof keyPath === 'string' ? keyPath : (keyPath ?? []).join('+')))
    .toSorted();
}

/** One row in every table of version 6. */
const V6_ROWS: Readonly<Record<string, readonly unknown[]>> = {
  repos: [sampleRepo(), sampleRepo({ id: 1002, fullName: 'example-user/fork', isFork: true })],
  syncState: [
    {
      key: 'owned',
      phase: 'idle',
      mode: null,
      runId: null,
      nextUrl: null,
      checkpointAt: null,
      highWaterMark: null,
      etag: null,
      lastFullAt: '2026-11-02T09:30:00.000Z',
      lastSuccessAt: null,
      lastError: null,
      skippedItems: 0,
      secondaryLimits: 0,
    },
  ],
  meta: [{ key: 'deviceId', value: 'device-1' }],
  tags: [{ id: 'tag-1', name: 'React', normalized: 'react', color: null, ...SYNC_META }],
  repoTags: [{ repoId: 1001, tagId: 'tag-1', origin: 'manual', ...SYNC_META }],
  notes: [{ repoId: 1001, body: 'Read the release notes first.', ...SYNC_META }],
  backups: [{ id: 'backup-1', createdAt: SYNC_META.updatedAt, reason: 'import', file: {} }],
  links: [
    {
      id: 'link-1',
      repoId: 1001,
      folderId: null,
      url: 'https://example.com/',
      title: 'example.com',
      position: 1024,
      createdAt: SYNC_META.updatedAt,
      ...SYNC_META,
    },
  ],
  savedRepos: [
    {
      repoId: 1003,
      nodeId: null,
      fullName: 'example-org/kept',
      savedAt: SYNC_META.updatedAt,
      importBatchId: 'batch-1',
      ...SYNC_META,
    },
  ],
  importBatches: [
    {
      id: 'batch-1',
      ownerLogin: 'example-org',
      originDeviceId: 'device-1',
      createdAt: SYNC_META.updatedAt,
      createdFolderIds: ['folder-1'],
      items: [{ repoId: 1003, action: 'save', folderId: 'folder-1', status: 'done' }],
      undoneAt: null,
      ...SYNC_META,
    },
  ],
  folders: [
    {
      id: 'folder-1',
      parentId: null,
      name: 'example-org',
      description: 'A summary of this owner, as the user wrote it.',
      position: 1024,
      githubList: null,
      ...SYNC_META,
    },
  ],
  folderItems: [{ folderId: 'folder-1', repoId: 1003, ...SYNC_META }],
  listsSnapshot: [
    {
      listId: 'UL_1',
      name: 'Reading',
      description: null,
      isPrivate: true,
      items: [{ nodeId: 'R_example_1001', repoId: 1001 }],
      fetchedAt: SYNC_META.updatedAt,
      folderId: null,
    },
  ],
  followUps: [
    {
      repoId: 1001,
      dueAt: '2026-11-10T09:00:00.000Z',
      snoozedUntil: null,
      nextFireAt: '2026-11-10T09:00:00.000Z',
      reason: null,
      status: 'open',
      lastNotifiedAt: null,
      ...SYNC_META,
    },
  ],
  undoLog: [
    {
      id: 'undo-1',
      createdAt: '2026-11-03T10:00:00.000Z',
      label: { action: 'tag', count: 1, name: 'React', target: null },
    },
  ],
  undoItems: [{ entryId: 'undo-1', seq: 0, repoId: 1001, patches: [], restar: null }],
  noteVersions: [
    {
      repoId: 1001,
      body: 'The note before the edits.',
      savedAt: SYNC_META.updatedAt,
      noteUpdatedAt: SYNC_META.updatedAt,
    },
  ],
};

describe('version 7 (fork status)', () => {
  it('keys fork statuses by repository and indexes checkedAt and parentKey (PRD 3.4)', async () => {
    await testDb().open();

    expect(testDb().verno).toBeGreaterThanOrEqual(7);
    expect(testDb().forkStatus.schema.primKey.keyPath).toBe('repoId');
    expect(indexPaths(testDb().forkStatus)).toEqual(['checkedAt', 'parentKey']);
  });

  it('migrates a version 6 database and keeps every table and row of it', async () => {
    const name = `test-migrate-v6-${crypto.randomUUID()}`;
    const v6 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 6));
    expect(Object.keys(V6_ROWS).toSorted()).toEqual(
      (await v6.open()).tables.map((table) => table.name).toSorted(),
    );
    for (const [table, records] of Object.entries(V6_ROWS)) {
      await v6.table(table).bulkPut([...records]);
    }
    v6.close();

    const v7 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 7));
    try {
      await v7.open();
      expect(v7.verno).toBe(7);
      for (const [table, records] of Object.entries(V6_ROWS)) {
        expect(await v7.table(table).toArray()).toEqual(records);
      }
      expect(await v7.forkStatus.count()).toBe(0);
    } finally {
      await v7.delete();
    }
  });

  it('validates a fork status row, and refuses one without a time or with a bad state', () => {
    const row = {
      repoId: 1002,
      fullName: 'example-user/fork',
      parentFullName: 'example-org/upstream',
      parentKey: 'example-org/upstream',
      state: 'behind',
      aheadBy: 0,
      behindBy: 3,
      checkedAt: '2026-11-08T09:00:00.000Z',
    };

    expect(forkStatusRecordSchema.safeParse(row).success).toBe(true);
    expect(forkStatusRecordSchema.safeParse({ ...row, state: null, parentKey: null }).success).toBe(
      true,
    );
    expect(forkStatusRecordSchema.safeParse({ ...row, checkedAt: 'yesterday' }).success).toBe(
      false,
    );
    expect(forkStatusRecordSchema.safeParse({ ...row, state: 'gone' }).success).toBe(false);
    expect(forkStatusRecordSchema.safeParse({ ...row, behindBy: -1 }).success).toBe(false);
  });

  // Security review LOW-3 (round 4): the time of a failed try is a field of the row, not an index,
  // so the database stays at version 7, and the rows of the user's version 7 database still pass.
  it('takes the time of a failed try as a plain field, still at version 7', async () => {
    const row = {
      repoId: 1002,
      fullName: 'example-user/fork',
      parentFullName: 'example-org/upstream',
      parentKey: 'example-org/upstream',
      state: 'behind',
      aheadBy: 0,
      behindBy: 3,
      checkedAt: '2026-11-08T09:00:00.000Z',
    } as const;
    const tried = { ...row, attemptedAt: '2026-11-08T10:00:00.000Z' };

    expect(DB_VERSIONS[6]).toEqual({
      version: 7,
      stores: { forkStatus: 'repoId, checkedAt, parentKey' },
    });
    expect(forkStatusRecordSchema.safeParse(tried).success).toBe(true);
    expect(forkStatusRecordSchema.safeParse({ ...tried, attemptedAt: 'soon' }).success).toBe(false);
    await testDb().forkStatus.put(tried);
    expect(await testDb().forkStatus.get(1002)).toEqual(tried);
    expect(indexPaths(testDb().forkStatus)).toEqual(['checkedAt', 'parentKey']);
  });
});
