import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { exportFileFixture, linkFixture, v1FileFixture } from '../../../tests/fixtures/export-file';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { successOf, userTables } from '../../../tests/support/export-import';
import { validateExportFile } from './export-file-schema';
import { previewImport } from './import-preview';

const testDb = setupTestDb();
const NONE = { added: 0, updated: 0, unchanged: 0, removed: 0 };

/** Local data: an older `tag-a`, a newer note on 101, a link only this device has, repo 101. */
async function seedLocal(): Promise<void> {
  const file = exportFileFixture();
  const [tagA] = file.tags;
  const [note] = file.notes;
  if (tagA === undefined || note === undefined) {
    throw new Error('The fixture lost its records.');
  }
  await testDb().tags.put({ ...tagA, updatedAt: '2026-10-01T00:00:00.000Z' });
  await testDb().notes.put({ ...note, body: 'local', updatedAt: '2026-11-02T00:00:00.000Z' });
  await testDb().links.put(linkFixture({ id: 'link-local', url: 'https://example.com/local' }));
  await testDb().repos.put(storedRepo(101));
}

describe('import-preview (T3.12)', () => {
  it('counts what a merge adds, updates and keeps in each collection', async () => {
    await seedLocal();
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    expect(await successOf(previewImport(testDb(), parsed, 'merge'))).toEqual({
      mode: 'merge',
      sourceVersion: 2,
      exportedAt: '2026-11-02T08:00:00.000Z',
      appVersion: '0.1.0',
      collections: {
        tags: { ...NONE, added: 1, updated: 1 },
        repoTags: { ...NONE, added: 2 },
        notes: { ...NONE, unchanged: 1 },
        followUps: { ...NONE, added: 1 },
        folders: NONE,
        folderItems: NONE,
        links: { ...NONE, added: 1 },
        savedRepos: { ...NONE, added: 1 },
        importBatches: { ...NONE, added: 1 },
      },
      unknownRepos: 1,
      mergedTags: 0,
      duplicateLinks: 0,
      treeRepairs: 0,
      crowdedLinkOwners: 0,
    });
  });

  it('counts what a replace removes, and replaces newer local records too', async () => {
    await seedLocal();
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    const preview = await successOf(previewImport(testDb(), parsed, 'replace'));

    expect(preview.mode).toBe('replace');
    expect(preview.collections.tags).toEqual({ ...NONE, added: 1, updated: 1 });
    expect(preview.collections.notes).toEqual({ ...NONE, updated: 1 });
    expect(preview.collections.links).toEqual({ ...NONE, added: 1, removed: 1 });
  });

  it('counts a tag that has a local name twin as an update of the local tag', async () => {
    const file = exportFileFixture();
    const local = { ...file.tags[0], id: 'local-1', updatedAt: '2026-10-01T00:00:00.000Z' };
    await testDb().tags.put(local as never);
    const parsed = await successOf(validateExportFile(file));

    const preview = await successOf(previewImport(testDb(), parsed, 'merge'));

    expect(preview.collections.tags).toEqual({ ...NONE, added: 1, updated: 1 });
  });

  it('shows the version of an older file', async () => {
    const parsed = await successOf(validateExportFile(v1FileFixture()));

    const preview = await successOf(previewImport(testDb(), parsed, 'merge'));

    expect(preview.sourceVersion).toBe(1);
    expect(preview.collections.links).toEqual(NONE);
    expect(preview.unknownRepos).toBe(1);
  });

  it('changes nothing', async () => {
    await seedLocal();
    const before = await userTables(testDb());
    const parsed = await successOf(validateExportFile(exportFileFixture()));

    await previewImport(testDb(), parsed, 'replace');

    expect(await userTables(testDb())).toEqual(before);
    expect(await testDb().backups.count()).toBe(0);
  });
});
