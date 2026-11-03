// The Phase 3 user data stores as the dashboard pages use them. Every store of a page shares ONE
// SyncMetaSource, so the stamps of all its writes keep increasing together (PRD 3.3); this module
// is the only place the UI gets it from, so it can switch to a shared accessor in one line.
import type { LinkStore } from '@/features/links/link-store';
import type { NoteStore } from '@/features/notes/note-store';
import type { SavedStore } from '@/features/saved/saved-store';
import type { RepoTagStore } from '@/features/tags/repo-tag-store';
import type { TagStore } from '@/features/tags/tag-store';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { SyncMetaSource } from '@/shared/sync-meta/sync-meta';

export interface UserStores {
  readonly db: RepoOrganizerDb;
  readonly tags: TagStore;
  readonly repoTags: RepoTagStore;
  readonly notes: NoteStore;
  readonly links: LinkStore;
  readonly saved: SavedStore;
}

/** The SyncMetaSource of this page for `db`: the same one on every call. */
export function uiSyncMeta(db: RepoOrganizerDb = getDb()): SyncMetaSource {
  throw new Error(`not implemented: ${typeof db}`);
}

/** The five user data stores on `db`, all with the page's SyncMetaSource. */
export function createUserStores(db: RepoOrganizerDb = getDb()): UserStores {
  throw new Error(`not implemented: ${typeof db}`);
}
