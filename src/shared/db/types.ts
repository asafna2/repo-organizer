// Records of the IndexedDB database "repo-organizer" (PRD 3.3, 3.4). GitHub-derived data (`Repo`)
// is written only by the sync engine, so a sync can never overwrite user data: tags, notes, links
// and dates live in their own tables from Phase 3 on.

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

export type MetaEntry = DeviceIdEntry | SchemaInfoEntry | ObfuscationKeyEntry | SyncAccountEntry;
export type MetaKey = MetaEntry['key'];
