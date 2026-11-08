import type { Table } from 'dexie';
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { RepoOrganizerDb } from './db';
import { DB_VERSIONS } from './schema';

// Version 4 (Phase 5): the follow-up table and the migration from version 3.

const testDb = setupTestDb();

const V4_TABLES = [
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
];

const SYNC_META = { updatedAt: '2026-11-03T09:30:00.000Z', deletedAt: null, deviceId: 'device-1' };

function indexPaths(table: Table): readonly string[] {
  return table.schema.indexes
    .map(({ keyPath }) => (typeof keyPath === 'string' ? keyPath : (keyPath ?? []).join('+')))
    .toSorted();
}
describe('version 4 (Phase 5 follow-up dates)', () => {
  const followUp = (
    repoId: number,
    nextFireAt: string | null,
    deletedAt: string | null = null,
  ) => ({
    repoId,
    dueAt: '2026-11-04T07:00:00.000Z',
    snoozedUntil: null,
    nextFireAt,
    reason: null,
    status: nextFireAt === null ? ('done' as const) : ('open' as const),
    lastNotifiedAt: null,
    ...SYNC_META,
    deletedAt,
  });

  it('keys follow-ups by repository and indexes nextFireAt (PRD 3.4)', async () => {
    await testDb().open();

    expect(testDb().followUps.schema.primKey.keyPath).toBe('repoId');
    expect(indexPaths(testDb().followUps)).toEqual(['nextFireAt']);
  });

  it('keeps done follow-ups and tombstones (a null nextFireAt) out of the index (A29)', async () => {
    await testDb().followUps.bulkPut([
      followUp(3, '2026-11-05T07:00:00.000Z'),
      followUp(1, null),
      followUp(2, '2026-11-04T07:00:00.000Z'),
      followUp(4, null, SYNC_META.updatedAt),
    ]);

    expect(await testDb().followUps.count()).toBe(4);
    expect(await testDb().followUps.orderBy('nextFireAt').primaryKeys()).toEqual([2, 3]);
    expect(
      await testDb()
        .followUps.where('nextFireAt')
        .belowOrEqual('2026-11-04T23:00:00.000Z')
        .primaryKeys(),
    ).toEqual([2]);
  });

  it('migrates a version 3 database and keeps every table and row of it', async () => {
    const name = `test-migrate-v3-${crypto.randomUUID()}`;
    const v3 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 3));
    const rows = {
      repos: [sampleRepo()],
      meta: [{ key: 'deviceId', value: 'device-1' }],
      notes: [{ repoId: 1001, body: 'הערה', ...SYNC_META }],
      folders: [
        {
          id: 'folder-1',
          parentId: null,
          name: 'Research',
          description: null,
          position: 1024,
          githubList: null,
          ...SYNC_META,
        },
      ],
      folderItems: [{ folderId: 'folder-1', repoId: 1001, ...SYNC_META }],
    };
    for (const [table, records] of Object.entries(rows)) {
      await v3.table(table).bulkPut(records);
    }
    v3.close();

    const v4 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 4));
    try {
      await v4.open();
      expect(v4.verno).toBe(4);
      expect(v4.tables.map((table) => table.name).toSorted()).toEqual(V4_TABLES);
      for (const [table, records] of Object.entries(rows)) {
        expect(await v4.table(table).toArray()).toEqual(records);
      }
      expect(await v4.followUps.count()).toBe(0);
    } finally {
      await v4.delete();
    }
  });
});
