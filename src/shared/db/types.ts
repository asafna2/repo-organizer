// Records of the IndexedDB database "repo-organizer" (PRD 3.3, 3.4). GitHub-derived data (`Repo`)
// is written only by the sync engine, so a sync can never overwrite user data: tags, notes, links
// and dates live in their own tables from Phase 3 on.
import type { StickerTone } from '@/shared/ui/theme/tokens';

/** ISO 8601 date-time in UTC, for example `2026-11-03T09:30:00Z`; validated with Zod. */
export type IsoDateTime = string;

/** The GitHub fields of a repository that PRD 3.3 keeps, as the API client returns them. */
export interface GitHubRepoFields {
  /** REST `id`, the primary key (A8): it survives renames, unlike `fullName`. */
  readonly id: number;
  // Gate G6 interim default (spike not run yet): list responses may lack `node_id`, so it is
  // nullable and P9 backfills it before any Lists write-back.
  readonly nodeId: string | null;
  /** `owner/name`, for display and DOM matching. */
  readonly fullName: string;
  readonly ownerLogin: string;
  readonly htmlUrl: string;
  readonly description: string | null;
  readonly topics: readonly string[];
  readonly language: string | null;
  readonly stargazersCount: number;
  readonly isFork: boolean;
  readonly isArchived: boolean;
  readonly isPrivate: boolean;
  readonly createdAt: IsoDateTime;
  readonly pushedAt: IsoDateTime | null;
}

/** Which GitHub list a repository came from. Saved repos (FR-19) are user data: `SavedRepo`. */
export interface RepoSources {
  readonly starred: boolean;
  readonly owned: boolean;
}

/** The sync run that last saw the repository in each list; reconcile compares it to the run id. */
export interface RepoSeen {
  readonly starredRunId: string | null;
  readonly ownedRunId: string | null;
}

export type RepoStatus = 'active' | 'gone';

/** A row of the `repos` table (key `id`; indexes `fullName`, `nodeId`). */
export interface Repo extends GitHubRepoFields {
  /** From the `application/vnd.github.star+json` wrapper; null when not starred. */
  readonly starredAt: IsoDateTime | null;
  readonly sources: RepoSources;
  readonly seen: RepoSeen;
  readonly status: RepoStatus;
  readonly goneAt: IsoDateTime | null;
}

export type SyncKey = 'starred' | 'owned' | 'lists' | 'gist';
export type SyncPhase = 'idle' | 'running' | 'error';
export type SyncMode = 'full' | 'incremental';

export interface SyncError {
  readonly code: string;
  /** The i18n key the dashboard shows, never raw text from GitHub. */
  readonly message: string;
  readonly at: IsoDateTime;
}

/** A row of the `syncState` table (key `key`): progress and checkpoint of one sync source. */
export interface SyncState {
  readonly key: SyncKey;
  readonly phase: SyncPhase;
  readonly mode: SyncMode | null;
  readonly runId: string | null;
  /** Checkpoint: the Link `rel="next"` URL of the next page to fetch. */
  readonly nextUrl: string | null;
  /** When the checkpoint was last saved; a checkpoint older than 60 minutes is abandoned. */
  readonly checkpointAt: IsoDateTime | null;
  /** The newest `starred_at` seen; the incremental sync stops when it reaches it. */
  readonly highWaterMark: IsoDateTime | null;
  // Gate G6 interim default (spike not run yet): no conditional requests, so it stays null.
  readonly etag: string | null;
  readonly lastFullAt: IsoDateTime | null;
  readonly lastSuccessAt: IsoDateTime | null;
  readonly lastError: SyncError | null;
  /**
   * Items of the current full run that failed validation without a readable id, so the run cannot
   * tell which repositories it saw: a run with any removes nothing unchecked (review H1).
   */
  readonly skippedItems: number;
  /** Secondary rate limits in a row; the resume waits 1, 2, then 4 minutes, then gives up (M4). */
  readonly secondaryLimits: number;
}

/** Rows of the `meta` table (key `key`): the device id and schema bookkeeping. */
export interface DeviceIdEntry {
  readonly key: 'deviceId';
  readonly value: string;
}

export interface SchemaInfoEntry {
  readonly key: 'schema';
  /** The last schema version whose data passed full validation after a migration (PRD 3.4). */
  readonly value: { readonly version: number; readonly validatedAt: IsoDateTime };
}

/**
 * The AES-GCM key that hides the token in storage.local (PRD 3.10). It is non-extractable and lives
 * only here, in the extension origin's IndexedDB, which content scripts cannot open (review M2).
 */
export interface ObfuscationKeyEntry {
  readonly key: 'obfuscationKey';
  readonly value: CryptoKey;
}

/** The GitHub login the sync state belongs to (review L9): another login starts afresh. */
export interface SyncAccountEntry {
  readonly key: 'syncAccount';
  readonly value: string;
}

/**
 * The newest SyncMeta stamp this device gave (review M4): every user data write reads it and
 * advances it in its own transaction, so stamps stay monotonic per device across contexts and
 * restarts, also after the clock steps back (PRD 3.3).
 */
export interface LastStampEntry {
  readonly key: 'lastStamp';
  readonly value: IsoDateTime;
}

export type MetaEntry =
  DeviceIdEntry | SchemaInfoEntry | ObfuscationKeyEntry | SyncAccountEntry | LastStampEntry;
export type MetaKey = MetaEntry['key'];

// Phase 3: user data (PRD 3.3). Every record the user creates carries SyncMeta, so the Gist sync
// of Phase 8 needs no migration: last-write-wins compares `(updatedAt, deviceId)` per record, and
// a deletion is a tombstone (`deletedAt`) that takes part in it like any update.

/** Sync bookkeeping of a user record (PRD 3.3, 3.7). */
export interface SyncMeta {
  /** Monotonic per device (shared/sync-meta/stamp.ts), even when the clock goes backwards. */
  readonly updatedAt: IsoDateTime;
  /** Set when the record was deleted: the record stays as a tombstone. */
  readonly deletedAt: IsoDateTime | null;
  readonly deviceId: string;
}

/** One of the eight sticker fills of the Catalog style (D50), stored by name, not by hex value. */
export type TagColor = StickerTone;

/** A row of `tags` (key `id`; unique index `normalized`, tombstones included). */
export interface Tag extends SyncMeta {
  readonly id: string;
  /** As the user typed it: NFC, trimmed, single spaces (tags/tag-normalize.ts). */
  readonly name: string;
  /** `name` in lower case: what makes two tags the same tag. */
  readonly normalized: string;
  readonly color: TagColor | null;
}

export type RepoTagOrigin = 'manual' | 'suggested';

/** A row of `repoTags` (key `[repoId+tagId]`; indexes `repoId`, `tagId`): one tag on one repo. */
export interface RepoTag extends SyncMeta {
  readonly repoId: number;
  readonly tagId: string;
  readonly origin: RepoTagOrigin;
}

/** A row of `notes` (key `repoId`): the free-text note of a repository; a tombstone has no body. */
export interface Note extends SyncMeta {
  readonly repoId: number;
  readonly body: string;
}

/**
 * A row of `noteVersions` (key `repoId`; index `savedAt`; security review M3): the note body from
 * before a run of edits made on a github.com page. Device state, never exported or synced.
 */
export interface NoteVersion {
  readonly repoId: number;
  /** The note as it was before the run. */
  readonly body: string;
  /** When the run began; the version is kept 14 days from then. */
  readonly savedAt: IsoDateTime;
  /** The note's stamp after the latest edit of the run: an edit elsewhere ends the run. */
  readonly noteUpdatedAt: IsoDateTime;
}

/**
 * A row of `links` (key `id`; sparse indexes `repoId`, `folderId`; FR-17, D39). Exactly one owner
 * is set. The kind (Drive, AI chat, ...) is never stored: it comes from the hostname (D38).
 */
export interface Link extends SyncMeta {
  readonly id: string;
  readonly repoId: number | null;
  readonly folderId: string | null;
  /** Normalized by links/link-schema.ts: http or https only, at most 2,048 characters. */
  readonly url: string;
  /** At most 200 characters; an empty title becomes the hostname. */
  readonly title: string;
  /** The order within the owner; a move rewrites only the moved record (links/link-order.ts). */
  readonly position: number;
  readonly createdAt: IsoDateTime;
}

/** A row of `savedRepos` (key `repoId`): a repository kept in the extension without a star. */
export interface SavedRepo extends SyncMeta {
  readonly repoId: number;
  // Gate G6 interim default, as on `Repo`: the refresh (T3.24) falls back to the full name.
  readonly nodeId: string | null;
  /** Shown before the first metadata refresh. */
  readonly fullName: string;
  readonly savedAt: IsoDateTime;
  /** Set when an owner-page import saved it (P7), so undo can find it. */
  readonly importBatchId: string | null;
}

export type ImportItemStatus = 'pending' | 'done' | 'failed' | 'skipped';

export interface ImportBatchItem {
  readonly repoId: number;
  readonly action: 'star' | 'save';
  readonly folderId: string | null;
  /** `skipped`: the repository was already starred or saved. */
  readonly status: ImportItemStatus;
}

/** A row of `importBatches` (key `id`; index `createdAt`): one owner-page import (FR-19, P7). */
export interface ImportBatch extends SyncMeta {
  readonly id: string;
  readonly ownerLogin: string;
  /** Only this device runs the pending star writes (PRD 3.7). */
  readonly originDeviceId: string;
  readonly createdAt: IsoDateTime;
  /** Undo deletes these folders, but only while they are empty. */
  readonly createdFolderIds: readonly string[];
  readonly items: readonly ImportBatchItem[];
  readonly undoneAt: IsoDateTime | null;
}

// Phase 4: folders (FR-06, FR-18) and the read snapshot of GitHub Lists (T4.10).

/** The GitHub List a folder is mapped to (Phase 9 write-back); null until the user maps one. */
export interface FolderGithubList {
  readonly listId: string;
  /** The list's own name on GitHub: at most 32 characters there (D44). */
  readonly name: string;
  readonly isPrivate: boolean;
  readonly lastPushedAt: IsoDateTime | null;
}

/**
 * A row of `folders` (key `id`; no index on `parentId`: the tree is built in memory). The tree
 * rules of FR-18 hold for live folders: no cycle, at most 4 levels, and no two siblings whose
 * names are equal after trim, NFC and case folding (folders/folder-tree.ts).
 */
export interface Folder extends SyncMeta {
  readonly id: string;
  /** null: a top-level folder (level 1). */
  readonly parentId: string | null;
  readonly name: string;
  readonly description: string | null;
  /** The order among its siblings, like a link's position; ties fall back to the id. */
  readonly position: number;
  readonly githubList: FolderGithubList | null;
}

/** A row of `folderItems` (key `[folderId+repoId]`; indexes `folderId`, `repoId`). */
export interface FolderItem extends SyncMeta {
  readonly folderId: string;
  readonly repoId: number;
}

/** One repository of a GitHub List, as the read import saw it. */
export interface ListSnapshotItem {
  readonly nodeId: string;
  /** GraphQL `databaseId`, the REST id; null when GitHub did not give one. */
  readonly repoId: number | null;
}

/**
 * A row of `listsSnapshot` (key `listId`): one GitHub List as the last read import (T4.10) saw
 * it. GitHub-derived, like `repos`: it is never exported and has no SyncMeta.
 */
export interface ListSnapshot {
  readonly listId: string;
  readonly name: string;
  readonly description: string | null;
  readonly isPrivate: boolean;
  readonly items: readonly ListSnapshotItem[];
  readonly fetchedAt: IsoDateTime;
  /**
   * The folder the import put the list's items in, or null when it made none (a name that cannot
   * be a folder name). A later run finds the folder by this id, so a rename does not make another
   * one, and a folder deleted since stays deleted (Phase 4 review M4).
   */
  readonly folderId: string | null;
}

// Phase 5: follow-up dates (FR-08, PRD 3.3, 3.6).

export type FollowUpStatus = 'open' | 'done';

/**
 * A row of `followUps` (key `repoId`; index `nextFireAt`): when to come back to a repository.
 * While it is open, `nextFireAt` is `snoozedUntil ?? dueAt`; a done follow-up and a tombstone
 * have a null `nextFireAt`, which IndexedDB leaves out of the index (A29), so the reminder scan
 * never sees them. Instants are stored in the canonical `toISOString()` form, so the index order
 * is the time order.
 */
export interface FollowUp extends SyncMeta {
  readonly repoId: number;
  readonly dueAt: IsoDateTime;
  readonly snoozedUntil: IsoDateTime | null;
  readonly nextFireAt: IsoDateTime | null;
  /** Why to come back, at most 280 characters; null when none was given. */
  readonly reason: string | null;
  readonly status: FollowUpStatus;
  /** When a browser notification last showed it; a new `nextFireAt` after it notifies again. */
  readonly lastNotifiedAt: IsoDateTime | null;
}

// Round 3 (the user's item 17, T11.06 brought forward): fork status.

/** How a fork stands against its upstream, in GitHub's compare words. */
export type ForkState = 'identical' | 'ahead' | 'behind' | 'diverged';

/**
 * A row of `forkStatus` (key `repoId`; indexes `checkedAt`, `parentKey`): how one of the viewer's
 * own forks stands against its upstream, from `GET /repos/{fork}` and the compare of the two
 * default branches. GitHub-derived like the Lists snapshot: no SyncMeta, never exported or synced;
 * refreshed at most daily (fork-refresh.ts) and on demand.
 */
export interface ForkStatus {
  readonly repoId: number;
  /** The fork, `owner/name`, as the check saw it. */
  readonly fullName: string;
  /** The upstream (`parent`), `owner/name`; null when GitHub named none. */
  readonly parentFullName: string | null;
  /** `parentFullName` in lower case, so the upstream's page finds "you have a fork". */
  readonly parentKey: string | null;
  /** null: the last check could not compare (no parent, a missing branch, no common history). */
  readonly state: ForkState | null;
  /** Commits the fork has that the upstream lacks. */
  readonly aheadBy: number;
  /** Commits the upstream has that the fork lacks. */
  readonly behindBy: number;
  readonly checkedAt: IsoDateTime;
  /**
   * Security review LOW-3 (round 3): when the last check failed (the row kept), so the fork goes to
   * the back of the next run; a good check writes a row without it. Not indexed: still version 7.
   */
  readonly attemptedAt?: IsoDateTime | undefined;
}

/** A repository that the user data of an export file refers to (PRD 3.3). */
export interface RepoRef {
  readonly id: number;
  // Gate G6 interim default, as on `Repo`: the node id may be unknown.
  readonly nodeId: string | null;
  readonly fullName: string;
}

/**
 * The JSON export file (FR-05, PRD 3.3), schema version 2: every user record, tombstones
 * included, in a deterministic order. Never included: the token, settings, the undo log, the
 * Lists outbox, the Lists snapshot and GitHub metadata beyond `repoRefs`. Folders and their
 * memberships arrive in Phase 4 with the tree (FR-18), and follow-up dates in Phase 5 (FR-08): the
 * field was in the file from version 1, empty until then, so no new version is needed.
 */
export interface ExportFile {
  readonly format: 'repo-organizer-export';
  readonly schemaVersion: 2;
  readonly exportedAt: IsoDateTime;
  readonly appVersion: string;
  readonly repoRefs: readonly RepoRef[];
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

/** Why a backup was taken: before an import (T3.12), so undo can restore it. */
export type BackupReason = 'import';

/**
 * A row of `backups` (key `id`; index `createdAt`): an automatic backup taken before an import,
 * as a whole export file. The newest three are kept (PRD 3.4). Fields outside the indexes need
 * no new schema version.
 */
export interface Backup {
  readonly id: string;
  readonly createdAt: IsoDateTime;
  readonly reason: BackupReason;
  readonly file: ExportFile;
}
