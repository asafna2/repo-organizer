// The Dexie database "repo-organizer" (PRD 3.4). Dexie opens it lazily on the first query, so
// creating an instance is cheap. Stores take a `RepoOrganizerDb` parameter so tests can pass a
// database with a unique name; production code uses `getDb()`.
import Dexie, { type EntityTable, type Table } from 'dexie';
import { DB_NAME, DB_VERSIONS, type DbVersion } from './schema';
import type {
  Backup,
  Folder,
  FolderItem,
  FollowUp,
  ForkStatus,
  ImportBatch,
  Link,
  ListSnapshot,
  MetaEntry,
  Note,
  NoteVersion,
  Repo,
  RepoTag,
  SavedRepo,
  SyncState,
  Tag,
} from './types';
import type { GistBackup, GistState, NoteBase, NoteConflict } from './gist-types';
import type { UndoEntry, UndoItem } from './undo-types';

export class RepoOrganizerDb extends Dexie {
  // Dexie creates the table properties itself; `declare` keeps class fields from shadowing them.
  declare readonly repos: EntityTable<Repo, 'id'>;
  declare readonly syncState: EntityTable<SyncState, 'key'>;
  declare readonly meta: EntityTable<MetaEntry, 'key'>;
  // Version 2 (Phase 3): user data.
  declare readonly tags: EntityTable<Tag, 'id'>;
  declare readonly repoTags: Table<RepoTag, [number, string]>;
  declare readonly notes: EntityTable<Note, 'repoId'>;
  declare readonly backups: EntityTable<Backup, 'id'>;
  declare readonly links: EntityTable<Link, 'id'>;
  declare readonly savedRepos: EntityTable<SavedRepo, 'repoId'>;
  declare readonly importBatches: EntityTable<ImportBatch, 'id'>;
  // Version 3 (Phase 4): folders and the read snapshot of GitHub Lists.
  declare readonly folders: EntityTable<Folder, 'id'>;
  declare readonly folderItems: Table<FolderItem, [string, number]>;
  declare readonly listsSnapshot: EntityTable<ListSnapshot, 'listId'>;
  // Version 4 (Phase 5): follow-up dates.
  declare readonly followUps: EntityTable<FollowUp, 'repoId'>;
  // Version 5 (Phase 6): the undo log of bulk actions (device state, not user data).
  declare readonly undoLog: EntityTable<UndoEntry, 'id'>;
  declare readonly undoItems: Table<UndoItem, [string, number]>;
  // Version 6 (Phase 7, security review M3): notes from before edits on github.com (device state).
  declare readonly noteVersions: EntityTable<NoteVersion, 'repoId'>;
  // Version 7 (round 3, T11.06 brought forward): how each own fork stands (GitHub-derived).
  declare readonly forkStatus: EntityTable<ForkStatus, 'repoId'>;
  // Version 8 (Phase 8): the device state of Gist sync (never exported or synced).
  declare readonly noteConflicts: EntityTable<NoteConflict, 'id'>;
  declare readonly gistNoteBases: EntityTable<NoteBase, 'repoId'>;
  declare readonly gistBackups: EntityTable<GistBackup, 'id'>;
  declare readonly gistState: EntityTable<GistState, 'key'>;

  constructor(name: string = DB_NAME, versions: readonly DbVersion[] = DB_VERSIONS) {
    super(name);
    versions.forEach(({ version, stores, upgrade }) => {
      const declared = this.version(version).stores(stores);
      if (upgrade !== undefined) {
        declared.upgrade(upgrade);
      }
    });
  }
}

export function createDb(name: string = DB_NAME): RepoOrganizerDb {
  return new RepoOrganizerDb(name);
}

let shared: RepoOrganizerDb | null = null;

/** The one database instance of this extension context. */
export function getDb(): RepoOrganizerDb {
  shared ??= createDb();
  return shared;
}
