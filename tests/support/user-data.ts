import { createLinkStore } from '../../src/features/links/link-store';
import { createNoteStore } from '../../src/features/notes/note-store';
import { createSavedStore } from '../../src/features/saved/saved-store';
import { createRepoTagStore } from '../../src/features/tags/repo-tag-store';
import { createTagStore } from '../../src/features/tags/tag-store';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import { createSyncMetaSource, type SyncMetaSource } from '../../src/shared/sync-meta/sync-meta';
import { manualClock, type ManualClock } from '../../src/shared/time/clock';
import { folderFixture } from '../fixtures/folders';

// Shared helpers for the tests of the Phase 3 user data stores (tags, notes, links, saved).

export const USER_NOW = Date.parse('2026-11-03T10:00:00.000Z');
export const USER_NOW_ISO = new Date(USER_NOW).toISOString();
export const TEST_DEVICE = 'device-test';

/** The ISO stamp `offsetMs` after USER_NOW. */
export function stampAt(offsetMs: number): string {
  return new Date(USER_NOW + offsetMs).toISOString();
}

/** Ids `prefix-1`, `prefix-2`, ... in order. */
export function idSequence(prefix: string): () => string {
  let made = 0;
  return () => {
    made += 1;
    return `${prefix}-${String(made)}`;
  };
}

export interface TestStoreDeps {
  readonly clock: ManualClock;
  readonly meta: SyncMetaSource;
  readonly newId: () => string;
}

/** A manual clock at USER_NOW, the test device id and ids `id-1`, `id-2`, ... */
export function testStoreDeps(db: RepoOrganizerDb, prefix = 'id'): TestStoreDeps {
  const clock = manualClock(USER_NOW);
  return {
    clock,
    meta: createSyncMetaSource(db, { clock, newId: () => TEST_DEVICE }),
    newId: idSequence(prefix),
  };
}

/**
 * Live user data on repositories 1 (a tag), 2 (a note), 3 (a link) and 4 (saved); only
 * tombstones on 5 (a removed tag, a deleted note, a removed link, an unsaved repository); and a
 * link owned by a folder, which belongs to no repository.
 */
export async function seedUserData(db: RepoOrganizerDb): Promise<void> {
  const deps = testStoreDeps(db, 'seed');
  const tags = createTagStore(db, deps);
  const repoTags = createRepoTagStore(db, deps);
  const notes = createNoteStore(db, deps);
  const links = createLinkStore(db, deps);
  const saved = createSavedStore(db, deps);
  const tag = await tags.create('kept');
  const tagId = tag.success ? tag.data.id : '';
  await repoTags.add(1, tagId);
  await notes.save(2, 'a note');
  await links.add({ repoId: 3 }, { url: 'example.com/doc' });
  await saved.save({ repoId: 4, nodeId: null, fullName: 'example-org/repo-4' });
  await repoTags.add(5, tagId);
  await repoTags.remove(5, tagId);
  await notes.save(5, 'gone soon');
  await notes.save(5, '');
  const link = await links.add({ repoId: 5 }, { url: 'example.com/old' });
  await links.remove(link.success ? link.data.id : '');
  await saved.save({ repoId: 5, nodeId: null, fullName: 'example-org/repo-5' });
  await saved.remove(5);
  await db.folders.put(folderFixture('folder-6'));
  await links.add({ folderId: 'folder-6' }, { url: 'example.com/folder' });
}
