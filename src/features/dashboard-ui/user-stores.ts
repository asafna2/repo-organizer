// The Phase 3 user data stores, the folder stores of Phase 4 and the follow-up store of Phase 5, as
// the dashboard pages use them. Every store of a page shares ONE SyncMetaSource (ui-sync-meta.ts),
// so the stamps of all its writes keep increasing together (PRD 3.3).
import { createFolderItemStore, type FolderItemStore } from '@/features/folders/folder-item-store';
import { createFolderStore, type FolderStore } from '@/features/folders/folder-store';
import { createFollowUpStore, type FollowUpStore } from '@/features/follow-ups/follow-up-store';
import { createLinkStore, type LinkStore } from '@/features/links/link-store';
import { createNoteStore, type NoteStore } from '@/features/notes/note-store';
import { createSavedStore, type SavedStore } from '@/features/saved/saved-store';
import { createRepoTagStore, type RepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore, type TagStore } from '@/features/tags/tag-store';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { uiSyncMeta } from './ui-sync-meta';

export { uiSyncMeta };

export interface UserStores {
  readonly db: RepoOrganizerDb;
  readonly tags: TagStore;
  readonly repoTags: RepoTagStore;
  readonly notes: NoteStore;
  readonly links: LinkStore;
  readonly saved: SavedStore;
  readonly folders: FolderStore;
  readonly folderItems: FolderItemStore;
  readonly followUps: FollowUpStore;
}

/** The user data stores on `db`, all with the page's SyncMetaSource. */
export function createUserStores(db: RepoOrganizerDb = getDb()): UserStores {
  const deps = { meta: uiSyncMeta(db) };
  return {
    db,
    tags: createTagStore(db, deps),
    repoTags: createRepoTagStore(db, deps),
    notes: createNoteStore(db, deps),
    links: createLinkStore(db, deps),
    saved: createSavedStore(db, deps),
    folders: createFolderStore(db, deps),
    folderItems: createFolderItemStore(db, deps),
    followUps: createFollowUpStore(db, deps),
  };
}
