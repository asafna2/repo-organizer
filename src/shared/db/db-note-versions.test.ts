import type { Table } from 'dexie';
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { RepoOrganizerDb } from './db';
import { DB_VERSIONS } from './schema';

// Version 6 (Phase 7, security review M3): `noteVersions`, the note of a repository as it was
// before a run of edits from a github.com page, and the migration from version 5. Like the undo
// log it is device state: no SyncMeta, never exported or synced.

const testDb = setupTestDb();

const V6_TABLES = [
  'backups',
  'folderItems',
  'folders',
  'followUps',
  'importBatches',
  'links',
  'listsSnapshot',
  'meta',
  'noteVersions',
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

describe('version 6 (Phase 7 note versions)', () => {
  it('keys note versions by repository and indexes savedAt (PRD 3.4)', async () => {
    await testDb().open();

    expect(testDb().verno).toBeGreaterThanOrEqual(6);
    expect(testDb().table('noteVersions').schema.primKey.keyPath).toBe('repoId');
    expect(indexPaths(testDb().table('noteVersions'))).toEqual(['savedAt']);
  });

  it('migrates a version 5 database and keeps every table and row of it', async () => {
    const name = `test-migrate-v5-${crypto.randomUUID()}`;
    const v5 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 5));
    const rows = {
      repos: [sampleRepo()],
      meta: [{ key: 'deviceId', value: 'device-1' }],
      tags: [{ id: 'tag-1', name: 'React', normalized: 'react', color: null, ...SYNC_META }],
      repoTags: [{ repoId: 1001, tagId: 'tag-1', origin: 'manual', ...SYNC_META }],
      notes: [{ repoId: 1001, body: 'Read the release notes first.', ...SYNC_META }],
      undoLog: [
        {
          id: 'undo-1',
          createdAt: '2026-11-03T10:00:00.000Z',
          label: { action: 'tag', count: 1, name: 'React', target: null },
        },
      ],
      undoItems: [{ entryId: 'undo-1', seq: 0, repoId: 1001, patches: [], restar: null }],
    };
    for (const [table, records] of Object.entries(rows)) {
      await v5.table(table).bulkPut(records);
    }
    v5.close();

    const v6 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 6));
    try {
      await v6.open();
      expect(v6.verno).toBe(6);
      expect(v6.tables.map((table) => table.name).toSorted()).toEqual(V6_TABLES);
      for (const [table, records] of Object.entries(rows)) {
        expect(await v6.table(table).toArray()).toEqual(records);
      }
      expect(await v6.table('noteVersions').count()).toBe(0);
    } finally {
      await v6.delete();
    }
  });
});
