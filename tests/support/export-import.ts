import { createLinkStore } from '../../src/features/links/link-store';
import { createNoteStore } from '../../src/features/notes/note-store';
import { createSavedStore } from '../../src/features/saved/saved-store';
import { createRepoTagStore } from '../../src/features/tags/repo-tag-store';
import { createTagStore } from '../../src/features/tags/tag-store';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import { importBatchRecordSchema } from '../../src/shared/db/user-schema';
import type { Result } from '../../src/shared/result';
import { storedRepo } from '../fixtures/corpus';
import { folderFixture } from '../fixtures/folders';
import { testStoreDeps } from './user-data';

// Shared helpers for the export, backup and import tests.

export const APP_VERSION = '0.1.0';

export async function successOf<T, E>(promise: Promise<Result<T, E>> | Result<T, E>): Promise<T> {
  const result = await promise;
  if (!result.success) {
    throw new Error(`Expected a success, got ${JSON.stringify(result.error)}.`);
  }
  return result.data;
}

export async function failureOf<T, E>(promise: Promise<Result<T, E>> | Result<T, E>): Promise<E> {
  const result = await promise;
  if (result.success) {
    throw new Error('Expected a failure.');
  }
  return result.error;
}

function idOf(result: Result<{ readonly id: string }, unknown>): string {
  if (!result.success) {
    throw new Error('Expected a record.');
  }
  return result.data.id;
}

/**
 * User data of every kind through the stores, with tombstones: tags on 101 and 102 (and a removed
 * one on 103), a Hebrew note on 101 and a deleted one on 104, two links on 101 and one on a
 * folder, a saved repository 105, an import batch, and `repos` rows for 101 to 103.
 */
export async function seedExportableData(db: RepoOrganizerDb, prefix = 'seed'): Promise<void> {
  const deps = testStoreDeps(db, prefix);
  const tags = createTagStore(db, deps);
  const repoTags = createRepoTagStore(db, deps);
  const notes = createNoteStore(db, deps);
  const links = createLinkStore(db, deps);
  await db.repos.bulkPut([storedRepo(101), storedRepo(102), storedRepo(103)]);
  const research = idOf(await tags.create('Research', 'mint'));
  const tools = idOf(await tags.create('כלים'));
  await repoTags.add(101, research);
  await repoTags.add(102, tools);
  await repoTags.add(103, research);
  await repoTags.remove(103, research);
  await notes.save(101, 'הערה בעברית about the spec');
  await notes.save(104, 'soon deleted');
  await notes.save(104, '');
  await links.add({ repoId: 101 }, { url: 'drive.google.com/file/d/abc', title: 'Spec' });
  await links.add({ repoId: 101 }, { url: 'chatgpt.com/c/123' });
  await db.folders.put(folderFixture('folder-1'));
  await links.add({ folderId: 'folder-1' }, { url: 'example.com/folder' });
  await createSavedStore(db, deps).save({
    repoId: 105,
    nodeId: 'R_example_105',
    fullName: 'example-org/saved-105',
  });
  await db.importBatches.put(
    importBatchRecordSchema.parse({
      id: `${prefix}-batch`,
      ownerLogin: 'example-org',
      originDeviceId: 'device-test',
      createdAt: '2026-11-02T08:00:00.000Z',
      createdFolderIds: [],
      items: [{ repoId: 105, action: 'save', folderId: null, status: 'done' }],
      undoneAt: null,
      updatedAt: '2026-11-02T08:00:00.000Z',
      deletedAt: null,
      deviceId: 'device-test',
    }),
  );
}

/** The six user data tables, each sorted by its key, for deep comparisons. */
export async function userTables(db: RepoOrganizerDb) {
  return {
    tags: await db.tags.toArray(),
    repoTags: await db.repoTags.toArray(),
    notes: await db.notes.toArray(),
    links: await db.links.toArray(),
    savedRepos: await db.savedRepos.toArray(),
    importBatches: await db.importBatches.toArray(),
  };
}
