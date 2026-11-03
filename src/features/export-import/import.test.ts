import { describe, expect, it, vi } from 'vitest';
import { exportFileFixture, v1FileFixture } from '../../../tests/fixtures/export-file';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  APP_VERSION,
  failureOf,
  seedExportableData,
  successOf,
  userTables,
} from '../../../tests/support/export-import';
import { USER_NOW, idSequence, testStoreDeps } from '../../../tests/support/user-data';
import { createTagStore } from '@/features/tags/tag-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createDb, type RepoOrganizerDb } from '@/shared/db/db';
import { fixedClock } from '@/shared/time/clock';
import { createBackupStore } from './backup-store';
import { parseExportFile, validateExportFile } from './export-file-schema';
import { exportUserData, serializeExportFile } from './export';
import { importUserData, undoImport } from './import';
import { previewImport } from './import-preview';

const testDb = setupTestDb();
const EXPORT_OPTIONS = { appVersion: APP_VERSION, clock: fixedClock(USER_NOW + 60_000) };

function importOptions() {
  return {
    appVersion: APP_VERSION,
    clock: fixedClock(USER_NOW + 3_600_000),
    newId: idSequence('backup'),
  };
}

async function withDb(run: (db: RepoOrganizerDb) => Promise<void>): Promise<void> {
  const db = createDb(`test-${crypto.randomUUID()}`);
  try {
    await run(db);
  } finally {
    await db.delete();
  }
}

describe('import: round trip (T3.12, T3.21)', () => {
  it('restores every record, links and saved repositories included, into an empty database', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());
    const exported = await successOf(exportUserData(testDb(), EXPORT_OPTIONS));

    await withDb(async (target) => {
      const parsed = await successOf(parseExportFile(serializeExportFile(exported)));
      await successOf(importUserData(target, parsed, 'replace', importOptions()));

      expect(await userTables(target)).toEqual(before);
      const again = await successOf(exportUserData(target, EXPORT_OPTIONS));
      expect({ ...again, repoRefs: [] }).toEqual({ ...exported, repoRefs: [] });
    });
  });

  it('keeps the stamps and devices of the file instead of stamping the records again', async () => {
    const file = exportFileFixture();

    await successOf(
      importUserData(testDb(), { file, sourceVersion: 2 }, 'replace', importOptions()),
    );

    expect(await testDb().tags.get('tag-a')).toEqual(file.tags[0]);
    expect(await testDb().links.toArray()).toEqual(file.links);
  });

  it('imports a version 1 file without links or saved repositories', async () => {
    const parsed = await successOf(validateExportFile(v1FileFixture()));

    await successOf(importUserData(testDb(), parsed, 'replace', importOptions()));

    const tables = await userTables(testDb());
    expect(tables.links).toEqual([]);
    expect(tables.savedRepos).toEqual([]);
    expect(tables.importBatches).toEqual([]);
    expect(tables.tags.map((tag) => tag.id)).toEqual(['tag-a', 'tag-b']);
  });

  it('changes nothing when a merge brings the same data back', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());
    const parsed = await successOf(
      validateExportFile(await successOf(exportUserData(testDb(), EXPORT_OPTIONS))),
    );

    const outcome = await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));

    expect(await userTables(testDb())).toEqual(before);
    expect(outcome.preview.collections.links).toEqual({
      added: 0,
      updated: 0,
      unchanged: 3,
      removed: 0,
    });
  });
});

describe('import: merge and replace', () => {
  it('merges a tag that has the name of a local tag into the local tag, with its repositories', async () => {
    const deps = testStoreDeps(testDb(), 'local');
    const local = await successOf(createTagStore(testDb(), deps).create('Research'));
    await successOf(createRepoTagStore(testDb(), deps).add(300, local.id));
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));

    const tags = await testDb().tags.toArray();
    expect(tags.filter((tag) => tag.normalized === 'research').map((tag) => tag.id)).toEqual([
      local.id,
    ]);
    const tagged = await testDb().repoTags.where('tagId').equals(local.id).toArray();
    expect(tagged.map((record) => record.repoId)).toEqual([101, 300]);
  });

  it('replaces the local records with the file, and removes those the file lacks', async () => {
    await seedExportableData(testDb());
    const file = exportFileFixture();

    await successOf(
      importUserData(testDb(), { file, sourceVersion: 2 }, 'replace', importOptions()),
    );

    const tables = await userTables(testDb());
    expect(tables.tags).toEqual(file.tags);
    expect(tables.notes).toEqual(file.notes);
    expect(tables.links).toEqual(file.links);
    expect(tables.savedRepos).toEqual(file.savedRepos);
  });
});

describe('import: backup and undo', () => {
  it('backs up the data before the import, and undo restores exactly that data', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    const outcome = await successOf(importUserData(testDb(), parsed, 'replace', importOptions()));

    expect(await userTables(testDb())).not.toEqual(before);
    const backup = await createBackupStore(testDb()).latest();
    expect(backup).toMatchObject({ id: outcome.backupId, reason: 'import' });
    expect(backup?.file.notes.map((note) => note.repoId)).toEqual([101, 104]);

    expect(await undoImport(testDb(), outcome.backupId)).toEqual({
      success: true,
      data: undefined,
    });
    expect(await userTables(testDb())).toEqual(before);
  });

  it('undoes a merge too', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());
    const parsed = await successOf(validateExportFile(exportFileFixture()));
    const outcome = await successOf(importUserData(testDb(), parsed, 'merge', importOptions()));

    await successOf(undoImport(testDb(), outcome.backupId));

    expect(await userTables(testDb())).toEqual(before);
  });

  it('refuses to undo with a backup that does not exist, and changes nothing', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());

    expect(await failureOf(undoImport(testDb(), 'backup-missing'))).toEqual({
      code: 'backup-not-found',
      messageKey: 'errors.import.backupNotFound',
    });
    expect(await userTables(testDb())).toEqual(before);
  });
});

describe('import: failures change nothing', () => {
  it('rolls back the import and its backup when the database fails halfway', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());
    const parsed = await successOf(validateExportFile(exportFileFixture()));
    vi.spyOn(testDb().links, 'bulkPut').mockRejectedValueOnce(new Error('quota'));

    expect(await failureOf(importUserData(testDb(), parsed, 'replace', importOptions()))).toEqual({
      code: 'storage',
      messageKey: 'errors.import.storage',
    });
    expect(await userTables(testDb())).toEqual(before);
    expect(await testDb().backups.count()).toBe(0);
  });

  it('refuses malformed, oversized and future files before anything is written', async () => {
    await seedExportableData(testDb());
    const before = await userTables(testDb());
    const good = serializeExportFile(exportFileFixture());
    const texts = [
      good.slice(0, good.length / 2),
      JSON.stringify({ ...exportFileFixture(), schemaVersion: 3 }),
      JSON.stringify({ ...exportFileFixture(), tags: [{ id: 'tag-x' }] }),
    ];

    for (const text of texts) {
      const parsed = parseExportFile(text);
      expect(parsed.success).toBe(false);
      if (parsed.success) {
        await importUserData(testDb(), parsed.data, 'replace', importOptions());
      }
    }
    expect(parseExportFile(good, { maxMb: 0.001 }).success).toBe(false);
    expect(await userTables(testDb())).toEqual(before);
    expect(await testDb().backups.count()).toBe(0);
  });

  it('refuses to import when the local data cannot be backed up', async () => {
    await seedExportableData(testDb());
    const [tag] = await testDb().tags.toArray();
    await testDb().tags.put({ ...tag, id: 'tag-bad', normalized: 'bad', color: 'neon' } as never);
    const before = await userTables(testDb());
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    expect(await failureOf(importUserData(testDb(), parsed, 'replace', importOptions()))).toEqual({
      code: 'storage',
      messageKey: 'errors.import.storage',
    });
    expect(await userTables(testDb())).toEqual(before);
    expect(await testDb().backups.count()).toBe(0);
  });

  it('refuses to restore a stored backup whose file no longer passes the checks', async () => {
    await seedExportableData(testDb());
    const parsed = await successOf(validateExportFile(exportFileFixture()));
    const outcome = await successOf(importUserData(testDb(), parsed, 'replace', importOptions()));
    const backup = await testDb().backups.get(outcome.backupId);
    await testDb().backups.put({ ...backup, file: { ...backup?.file, schemaVersion: 3 } } as never);
    const before = await userTables(testDb());

    expect(await failureOf(undoImport(testDb(), outcome.backupId))).toMatchObject({
      code: 'future-version',
    });
    expect(await userTables(testDb())).toEqual(before);
  });

  it('reports a database failure of the undo and of the preview as a storage error', async () => {
    vi.spyOn(testDb(), 'transaction').mockRejectedValue(new Error('disk'));
    const parsed = await successOf(validateExportFile(exportFileFixture()));
    const storage = { code: 'storage', messageKey: 'errors.import.storage' };

    expect(await failureOf(undoImport(testDb(), 'backup-1'))).toEqual(storage);
    expect(await failureOf(previewImport(testDb(), parsed, 'merge'))).toEqual(storage);
  });
});
