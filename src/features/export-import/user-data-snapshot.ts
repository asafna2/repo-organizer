// The user data tables, read together: the export (T3.11), the backup taken before an import and
// the import itself (T3.12) all work on one consistent snapshot. Phase 4 adds the folders and
// their memberships (T4.09), Phase 5 the follow-up dates (T5.08). Read inside a transaction that covers `userDataTables(db)`, so no
// store writes in between.
import type { Table } from 'dexie';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type {
  Folder,
  FolderItem,
  FollowUp,
  ImportBatch,
  Link,
  Note,
  RepoTag,
  SavedRepo,
  Tag,
} from '@/shared/db/types';

export interface UserDataSnapshot {
  readonly tags: readonly Tag[];
  readonly repoTags: readonly RepoTag[];
  readonly notes: readonly Note[];
  readonly followUps: readonly FollowUp[];
  readonly folders: readonly Folder[];
  readonly folderItems: readonly FolderItem[];
  readonly links: readonly Link[];
  readonly savedRepos: readonly SavedRepo[];
  readonly importBatches: readonly ImportBatch[];
}

export type UserDataCollection = keyof UserDataSnapshot;

export const USER_DATA_COLLECTIONS: readonly UserDataCollection[] = [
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

export const EMPTY_SNAPSHOT: UserDataSnapshot = {
  tags: [],
  repoTags: [],
  notes: [],
  followUps: [],
  folders: [],
  folderItems: [],
  links: [],
  savedRepos: [],
  importBatches: [],
};

/** The tables a transaction must cover to read or replace the user data. */
export function userDataTables(db: RepoOrganizerDb): readonly Table[] {
  return [
    db.tags,
    db.repoTags,
    db.notes,
    db.followUps,
    db.folders,
    db.folderItems,
    db.links,
    db.savedRepos,
    db.importBatches,
  ];
}

/** Every user record, tombstones included, each table in key order. */
export async function readUserData(db: RepoOrganizerDb): Promise<UserDataSnapshot> {
  return {
    tags: await db.tags.toArray(),
    repoTags: await db.repoTags.toArray(),
    notes: await db.notes.toArray(),
    followUps: await db.followUps.toArray(),
    folders: await db.folders.toArray(),
    folderItems: await db.folderItems.toArray(),
    links: await db.links.toArray(),
    savedRepos: await db.savedRepos.toArray(),
    importBatches: await db.importBatches.toArray(),
  };
}

/** The repositories the records refer to (folder links refer to none), ascending, each once. */
export function referencedRepoIds(snapshot: UserDataSnapshot): readonly number[] {
  const ids = [
    ...snapshot.repoTags.map((record) => record.repoId),
    ...snapshot.notes.map((note) => note.repoId),
    ...snapshot.followUps.map((followUp) => followUp.repoId),
    ...snapshot.folderItems.map((item) => item.repoId),
    ...snapshot.links.flatMap((link) => (link.repoId === null ? [] : [link.repoId])),
    ...snapshot.savedRepos.map((saved) => saved.repoId),
    ...snapshot.importBatches.flatMap((batch) => batch.items.map((item) => item.repoId)),
  ];
  return [...new Set(ids)].toSorted((a, b) => a - b);
}
