import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import {
  APP_VERSION,
  failureOf,
  seedExportableData,
  successOf,
} from '../../../tests/support/export-import';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import { USER_NOW } from '../../../tests/support/user-data';
import { createDb } from '@/shared/db/db';
import { fixedClock } from '@/shared/time/clock';
import { validateExportFile } from './export-file-schema';
import { exportFileName, exportUserData, serializeExportFile } from './export';

const testDb = setupTestDb();
const OPTIONS = { appVersion: APP_VERSION, clock: fixedClock(USER_NOW + 60_000) };

const TOP_LEVEL_KEYS = [
  'format',
  'schemaVersion',
  'exportedAt',
  'appVersion',
  'repoRefs',
  'tags',
  'repoTags',
  'notes',
  'followUps',
  'folders',
  'folderItems',
  'links',
  'savedRepos',
  'importBatches',
];

describe('export: the file (T3.11)', () => {
  it('writes every user record, tombstones included, as a valid version 2 file', async () => {
    await seedExportableData(testDb());

    const file = await successOf(exportUserData(testDb(), OPTIONS));

    expect(file).toMatchObject({
      format: 'repo-organizer-export',
      schemaVersion: 2,
      exportedAt: '2026-11-03T10:01:00.000Z',
      appVersion: APP_VERSION,
    });
    expect(file.folders.map((folder) => [folder.name, folder.parentId, folder.deletedAt])).toEqual([
      ['Research', null, null],
      ['Papers', 'seed-5', null],
      ['Old', null, expect.stringMatching(/^2026-11-03T/u)],
    ]);
    expect(
      file.folderItems.map((item) => [item.folderId, item.repoId, item.deletedAt === null]),
    ).toEqual([
      ['seed-5', 102, true],
      ['seed-6', 101, true],
      ['seed-7', 103, false],
    ]);
    expect(file.tags.map((tag) => tag.name)).toEqual(['Research', 'כלים']);
    expect(file.repoTags).toHaveLength(3);
    expect(file.repoTags.filter((record) => record.deletedAt !== null)).toHaveLength(1);
    expect(file.notes.map((note) => [note.repoId, note.body])).toEqual([
      [101, 'הערה בעברית about the spec'],
      [104, ''],
    ]);
    expect(file.links.map((link) => link.url)).toEqual([
      'https://drive.google.com/file/d/abc',
      'https://chatgpt.com/c/123',
      'https://example.com/folder',
    ]);
    expect(file.savedRepos.map((saved) => saved.repoId)).toEqual([105]);
    expect(file.importBatches.map((batch) => batch.id)).toEqual(['seed-batch']);
    expect(validateExportFile(file)).toEqual({ success: true, data: { file, sourceVersion: 2 } });
  });

  it('writes the follow-ups, done ones and tombstones included, by repository (T5.08)', async () => {
    await seedExportableData(testDb());

    const file = await successOf(exportUserData(testDb(), OPTIONS));

    expect(
      file.followUps.map((item) => [item.repoId, item.status, item.nextFireAt, item.reason]),
    ).toEqual([
      [101, 'open', '2026-11-04T10:00:00.000Z', 'לבדוק את ה-release'],
      [102, 'open', '2026-11-05T10:00:00.000Z', null],
      [103, 'done', null, null],
      [104, 'open', null, null],
    ]);
    expect(file.followUps.map((item) => item.deletedAt !== null)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('holds no token, no settings and nothing but the file fields', async () => {
    await fakeBrowser.storage.local.set({
      'auth.token': TEST_TOKEN,
      'settings.v1': { theme: 'dark', listMode: 'compact', look: 'original' },
    });
    await seedExportableData(testDb());

    const file = await successOf(exportUserData(testDb(), OPTIONS));
    const text = serializeExportFile(file);

    expect(Object.keys(file)).toEqual(TOP_LEVEL_KEYS);
    expect(text).not.toContain(TEST_TOKEN);
    expect(text).not.toContain('compact');
    // D64: the look stays on the device, like the theme.
    expect(text).not.toMatch(/token|settings|listMode|theme|"look"/i);
  });

  it('refers to the repositories of the records, from the corpus or the saved record', async () => {
    await seedExportableData(testDb());

    const file = await successOf(exportUserData(testDb(), OPTIONS));

    expect(file.repoRefs).toEqual([
      { id: 101, nodeId: 'R_example_101', fullName: 'example-user/repo-101' },
      { id: 102, nodeId: 'R_example_102', fullName: 'example-user/repo-102' },
      { id: 103, nodeId: 'R_example_103', fullName: 'example-user/repo-103' },
      { id: 105, nodeId: 'R_example_105', fullName: 'example-org/saved-105' },
    ]);
  });

  it('keeps no GitHub metadata beyond the repository references', async () => {
    await testDb().repos.put(storedRepo(101, { description: 'private description text' }));
    await seedExportableData(testDb());

    const text = serializeExportFile(await successOf(exportUserData(testDb(), OPTIONS)));

    expect(text).not.toContain('private description text');
    expect(text).not.toContain('stargazersCount');
  });
});

describe('export: deterministic order', () => {
  it('gives the same text for the same data written in another order', async () => {
    const other = createDb(`test-${crypto.randomUUID()}`);
    try {
      await seedExportableData(testDb());
      const records = {
        tags: await testDb().tags.toArray(),
        repoTags: await testDb().repoTags.toArray(),
        notes: await testDb().notes.toArray(),
        followUps: await testDb().followUps.toArray(),
        folders: await testDb().folders.toArray(),
        folderItems: await testDb().folderItems.toArray(),
        links: await testDb().links.toArray(),
        savedRepos: await testDb().savedRepos.toArray(),
        importBatches: await testDb().importBatches.toArray(),
        repos: await testDb().repos.toArray(),
      };
      for (const [table, rows] of Object.entries(records)) {
        const reversed = rows
          .toReversed()
          .map((row) => Object.fromEntries(Object.entries(row).toReversed()));
        await other.table(table).bulkPut(reversed);
      }

      const first = serializeExportFile(await successOf(exportUserData(testDb(), OPTIONS)));
      const second = serializeExportFile(await successOf(exportUserData(other, OPTIONS)));

      expect(second).toBe(first);
    } finally {
      await other.delete();
    }
  });

  it('sorts every collection by its key', async () => {
    await seedExportableData(testDb());

    const file = await successOf(exportUserData(testDb(), OPTIONS));
    const sorted = <T>(keys: readonly T[]) => [...keys].toSorted();

    expect(file.tags.map((tag) => tag.id)).toEqual(sorted(file.tags.map((tag) => tag.id)));
    expect(file.links.map((link) => link.id)).toEqual(sorted(file.links.map((link) => link.id)));
    expect(file.repoTags.map((record) => record.repoId)).toEqual([101, 102, 103]);
    expect(file.notes.map((note) => note.repoId)).toEqual([101, 104]);
    expect(file.folders.map((folder) => folder.id)).toEqual(sorted(file.folders.map((f) => f.id)));
    expect(file.folderItems.map((item) => `${item.folderId}:${String(item.repoId)}`)).toEqual([
      'seed-5:102',
      'seed-6:101',
      'seed-7:103',
    ]);
  });
});

describe('export: text and file name', () => {
  it('serializes to indented JSON with a final newline that parses back to the file', async () => {
    await seedExportableData(testDb());
    const file = await successOf(exportUserData(testDb(), OPTIONS));

    const text = serializeExportFile(file);

    expect(text.endsWith('}\n')).toBe(true);
    expect(text.startsWith('{\n  "format": "repo-organizer-export",\n  "schemaVersion": 2,')).toBe(
      true,
    );
    expect(JSON.parse(text)).toEqual(file);
  });

  it('names the file after the export day', async () => {
    const file = await successOf(exportUserData(testDb(), OPTIONS));

    expect(exportFileName(file)).toBe('repo-organizer-export-2026-11-03.json');
  });
});

describe('export: failures', () => {
  it('refuses to export a stored record of an unexpected shape, naming its collection', async () => {
    await seedExportableData(testDb());
    const [tag] = await testDb().tags.toArray();
    await testDb().tags.put({ ...tag, id: 'tag-bad', normalized: 'bad', color: 'neon' } as never);

    expect(await failureOf(exportUserData(testDb(), OPTIONS))).toEqual({
      code: 'invalid-data',
      collection: 'tags',
      messageKey: 'errors.export.invalidData',
    });
  });

  it('reports a database failure as a storage error', async () => {
    vi.spyOn(testDb(), 'transaction').mockRejectedValue(new Error('disk'));

    expect(await failureOf(exportUserData(testDb(), OPTIONS))).toEqual({
      code: 'storage',
      messageKey: 'errors.export.storage',
    });
  });
});
