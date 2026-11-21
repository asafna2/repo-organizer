import type { Table } from 'dexie';
import { describe, expect, it } from 'vitest';
import { V7_ROWS } from '../../../tests/fixtures/db-rows';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { RepoOrganizerDb } from './db';
import { DB_VERSIONS } from './schema';

// Version 8 (Phase 8, T8.05; PRD 3.4, 3.7): the device state of Gist sync. `noteConflicts` keeps
// the text that lost a merge, `gistNoteBases` the note versions both sides agreed on, `gistBackups`
// the user data before a sync wrote, and `gistState` the sync's own row. Versions up to 7 are
// frozen; version 8 only adds tables, so every row of version 7 stays as it was.

const testDb = setupTestDb();

function indexPaths(table: Table): readonly string[] {
  return table.schema.indexes
    .map(({ keyPath }) => (typeof keyPath === 'string' ? keyPath : (keyPath ?? []).join('+')))
    .toSorted();
}

describe('version 8 (Gist sync)', () => {
  it('adds the four tables with their keys and indexes', async () => {
    await testDb().open();

    expect(testDb().verno).toBe(8);
    expect(testDb().noteConflicts.schema.primKey.keyPath).toBe('id');
    expect(indexPaths(testDb().noteConflicts)).toEqual(['detectedAt', 'repoId']);
    expect(testDb().gistNoteBases.schema.primKey.keyPath).toBe('repoId');
    expect(testDb().gistBackups.schema.primKey.keyPath).toBe('id');
    expect(indexPaths(testDb().gistBackups)).toEqual(['createdAt']);
    expect(testDb().gistState.schema.primKey.keyPath).toBe('key');
  });

  it('leaves versions 1 to 7 as they were released', () => {
    expect(DB_VERSIONS.map(({ version }) => version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(DB_VERSIONS[6]).toEqual({
      version: 7,
      stores: { forkStatus: 'repoId, checkedAt, parentKey' },
    });
    expect(DB_VERSIONS[7]?.upgrade).toBeUndefined();
  });

  it('migrates a version 7 database and keeps every table and row of it', async () => {
    const name = `test-migrate-v7-${crypto.randomUUID()}`;
    const v7 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 7));
    expect(Object.keys(V7_ROWS).toSorted()).toEqual(
      (await v7.open()).tables.map((table) => table.name).toSorted(),
    );
    for (const [table, records] of Object.entries(V7_ROWS)) {
      await v7.table(table).bulkPut([...records]);
    }
    v7.close();

    const v8 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 8));
    try {
      await v8.open();
      expect(v8.verno).toBe(8);
      for (const [table, records] of Object.entries(V7_ROWS)) {
        expect(await v8.table(table).toArray()).toEqual(records);
      }
      expect(await v8.noteConflicts.count()).toBe(0);
      expect(await v8.gistState.count()).toBe(0);
    } finally {
      await v8.delete();
    }
  });
});
