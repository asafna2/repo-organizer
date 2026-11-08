import type { Table } from 'dexie';
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { RepoOrganizerDb } from './db';
import { DB_VERSIONS } from './schema';

// Version 5 (Phase 6): the undo log (PRD 3.4, D21) and the migration from version 4. The undo log
// is device state, not user data: it has no SyncMeta and is never exported or synced. An entry is
// a small header in `undoLog` and its patches are rows of `undoItems` (review M4), so a run that
// appends a repository a second writes one row, not the whole entry again.

const testDb = setupTestDb();

const V5_TABLES = [
  'backups',
  'folderItems',
  'folders',
  'followUps',
  'importBatches',
  'links',
  'listsSnapshot',
  'meta',
  'notes',
  'repoTags',
  'repos',
  'savedRepos',
  'syncState',
  'tags',
  'undoItems',
  'undoLog',
];

const SYNC_META = { updatedAt: '2026-11-03T09:30:00.000Z', deletedAt: null, deviceId: 'device-1' };

function indexPaths(table: Table): readonly string[] {
  return table.schema.indexes
    .map(({ keyPath }) => (typeof keyPath === 'string' ? keyPath : (keyPath ?? []).join('+')))
    .toSorted();
}

describe('version 5 (Phase 6 undo log)', () => {
  it('keys undo entries by id and indexes createdAt (PRD 3.4)', async () => {
    await testDb().open();

    expect(testDb().verno).toBeGreaterThanOrEqual(5);
    expect(testDb().table('undoLog').schema.primKey.keyPath).toBe('id');
    expect(indexPaths(testDb().table('undoLog'))).toEqual(['createdAt']);
  });

  it('keys undo items by entry and position, and indexes the entry and its repositories', async () => {
    await testDb().open();

    expect(testDb().table('undoItems').schema.primKey.keyPath).toEqual(['entryId', 'seq']);
    expect(indexPaths(testDb().table('undoItems'))).toEqual(['entryId', 'entryId+repoId']);
  });

  it('reads the items of an entry in order, and one repository by the entry and its id', async () => {
    const item = (entryId: string, seq: number, repoId: number | null) => ({
      entryId,
      seq,
      repoId,
      patches: [],
      restar: null,
    });
    await testDb()
      .table('undoItems')
      .bulkPut([item('undo-1', 1, 7), item('undo-2', 0, 7), item('undo-1', 0, null)]);

    const ordered = await testDb().table('undoItems').where('entryId').equals('undo-1').toArray();
    const one = await testDb()
      .table('undoItems')
      .where('[entryId+repoId]')
      .equals(['undo-1', 7])
      .toArray();

    expect(ordered.map((row: { seq: number }) => row.seq)).toEqual([0, 1]);
    expect(one).toEqual([item('undo-1', 1, 7)]);
  });

  it('reads undo entries in createdAt order through the index', async () => {
    const entry = (id: string, createdAt: string) => ({ id, createdAt, inverse: [] });
    await testDb()
      .table('undoLog')
      .bulkPut([
        entry('undo-2', '2026-11-03T10:00:00.000Z'),
        entry('undo-1', '2026-11-02T10:00:00.000Z'),
      ]);

    expect(await testDb().table('undoLog').orderBy('createdAt').primaryKeys()).toEqual([
      'undo-1',
      'undo-2',
    ]);
  });

  it('migrates a version 4 database and keeps every table and row of it', async () => {
    const name = `test-migrate-v4-${crypto.randomUUID()}`;
    const v4 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 4));
    const rows = {
      repos: [sampleRepo()],
      meta: [{ key: 'deviceId', value: 'device-1' }],
      tags: [{ id: 'tag-1', name: 'React', normalized: 'react', color: null, ...SYNC_META }],
      repoTags: [{ repoId: 1001, tagId: 'tag-1', origin: 'manual', ...SYNC_META }],
      folderItems: [{ folderId: 'folder-1', repoId: 1001, ...SYNC_META }],
      followUps: [
        {
          repoId: 1001,
          dueAt: '2026-11-04T07:00:00.000Z',
          snoozedUntil: null,
          nextFireAt: '2026-11-04T07:00:00.000Z',
          reason: null,
          status: 'open',
          lastNotifiedAt: null,
          ...SYNC_META,
        },
      ],
    };
    for (const [table, records] of Object.entries(rows)) {
      await v4.table(table).bulkPut(records);
    }
    v4.close();

    const v5 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 5));
    try {
      await v5.open();
      expect(v5.verno).toBe(5);
      expect(v5.tables.map((table) => table.name).toSorted()).toEqual(V5_TABLES);
      for (const [table, records] of Object.entries(rows)) {
        expect(await v5.table(table).toArray()).toEqual(records);
      }
      expect(await v5.table('undoLog').count()).toBe(0);
      expect(await v5.table('undoItems').count()).toBe(0);
    } finally {
      await v5.delete();
    }
  });
});
