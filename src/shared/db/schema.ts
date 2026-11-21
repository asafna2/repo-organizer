// The IndexedDB layout (PRD 3.4) and the Zod schemas of its records. Stores validate with these
// schemas when they write (PRD 3.4: reads are trusted for speed; a full check runs after each
// migration).
import type { Transaction } from 'dexie';
import { z } from 'zod';
import type { ForkStatus, MetaEntry, Repo, SyncKey, SyncState } from './types';

export const DB_NAME = 'repo-organizer';

export interface DbVersion {
  readonly version: number;
  /** Dexie store specs: primary key first, then indexes. `null` drops a table. */
  readonly stores: Readonly<Record<string, string | null>>;
  /** Moves existing rows to the new shape; runs once, inside the version-change transaction. */
  readonly upgrade?: (transaction: Transaction) => Promise<void>;
}

/**
 * Every schema version, oldest first. A released version is never edited: a later phase appends
 * `{ version: n + 1, stores: { newTable: '...' } }`, and Dexie keeps the tables of earlier
 * versions. Booleans are never indexed (A29): filters on them run in memory.
 */
export const DB_VERSIONS: readonly DbVersion[] = [
  { version: 1, stores: { repos: 'id, fullName, nodeId', syncState: 'key', meta: 'key' } },
  // Phase 3: every user data table of P3, in one version (it was not released in between).
  // `links` indexes `repoId` and `folderId` sparsely: a null owner is not indexed (A29).
  // `importBatches` stays empty until P7, so P7 needs no new version.
  {
    version: 2,
    stores: {
      tags: 'id, &normalized',
      repoTags: '[repoId+tagId], repoId, tagId',
      notes: 'repoId, updatedAt',
      backups: 'id, createdAt',
      links: 'id, repoId, folderId, updatedAt',
      savedRepos: 'repoId, updatedAt',
      importBatches: 'id, createdAt',
    },
  },
  // Phase 4: folders (FR-06, FR-18) and the read snapshot of GitHub Lists (T4.10). `folders`
  // has no index on `parentId`: the tree, hundreds of folders at most, is built in memory.
  {
    version: 3,
    stores: {
      folders: 'id',
      folderItems: '[folderId+repoId], folderId, repoId',
      listsSnapshot: 'listId',
    },
  },
  // Phase 5: follow-up dates (FR-08, PRD 3.6). Only an open follow-up has a `nextFireAt`, so a
  // done one or a tombstone is not in the index (A29) and the reminder scan never reads it.
  { version: 4, stores: { followUps: 'repoId, nextFireAt' } },
  // Phase 6: the undo log of bulk actions (D21: 20 entries or 7 days). Device state, not user
  // data: no SyncMeta, never exported or synced (PRD 3.3, 3.7); `createdAt` orders the pruning.
  // An entry is a small header in `undoLog` and its patches are rows of `undoItems` (review M4),
  // in order by `seq`, so an unstar run appends one row a repository and its undo removes one.
  {
    version: 5,
    stores: { undoLog: 'id, createdAt', undoItems: '[entryId+seq], entryId, [entryId+repoId]' },
  },
  // Phase 7 (security review M3): the note of a repository as it was before a run of edits from a
  // github.com page, for 14 days. Device state like the undo log: no SyncMeta, never exported or
  // synced; `savedAt` orders the pruning.
  { version: 6, stores: { noteVersions: 'repoId, savedAt' } },
  // Round 3 (the user's item 17, T11.06 brought forward): how each of the viewer's own forks
  // stands against its upstream. GitHub-derived like the Lists snapshot: no SyncMeta, never
  // exported or synced. Only a new table, so every row of version 6 stays as it is (Dexie keeps
  // the tables of earlier versions); `parentKey` (lower case) finds a fork from its upstream.
  { version: 7, stores: { forkStatus: 'repoId, checkedAt, parentKey' } },
  // Phase 8 (T8.05, PRD 3.7): the device state of Gist sync, never exported or synced (gist-types.ts):
  // conflict copies of notes, the note versions both sides agreed on, the backups taken before a
  // sync wrote (`createdAt` orders the pruning) and the sync's own row. Only new tables, so every
  // row of version 7 stays as it is.
  {
    version: 8,
    stores: {
      noteConflicts: 'id, repoId, detectedAt',
      gistNoteBases: 'repoId',
      gistBackups: 'id, createdAt',
      gistState: 'key',
    },
  },
];

const isoDateTime = z.iso.datetime();

/**
 * Size caps a little above what GitHub allows (security review L4): a description, at most 20
 * topics of 50 characters, a 39-character login plus a 100-character name. The GitHub REST
 * schemas use the same caps, so a record that passed them is never refused here.
 */
export const REPO_FIELD_CAPS = {
  nodeId: 100,
  fullName: 140,
  login: 100,
  url: 2048,
  description: 1000,
  topics: 20,
  topic: 50,
  language: 100,
} as const;

/** A repository page on https://github.com; no other scheme or host (security review L4). */
export const githubHtmlUrlSchema = z
  .url({ protocol: /^https$/, hostname: /^github\.com$/ })
  .max(REPO_FIELD_CAPS.url);

export const repoRecordSchema: z.ZodType<Repo> = z
  .object({
    id: z.number().int().positive(),
    // Gate G6 interim default (spike not run yet): the node id may be missing until P9 backfills.
    nodeId: z.string().min(1).max(REPO_FIELD_CAPS.nodeId).nullable(),
    fullName: z.string().min(3).max(REPO_FIELD_CAPS.fullName),
    ownerLogin: z.string().min(1).max(REPO_FIELD_CAPS.login),
    htmlUrl: githubHtmlUrlSchema,
    description: z.string().max(REPO_FIELD_CAPS.description).nullable(),
    topics: z.array(z.string().max(REPO_FIELD_CAPS.topic)).max(REPO_FIELD_CAPS.topics).readonly(),
    language: z.string().max(REPO_FIELD_CAPS.language).nullable(),
    stargazersCount: z.number().int().nonnegative(),
    isFork: z.boolean(),
    isArchived: z.boolean(),
    isPrivate: z.boolean(),
    createdAt: isoDateTime,
    pushedAt: isoDateTime.nullable(),
    starredAt: isoDateTime.nullable(),
    sources: z.object({ starred: z.boolean(), owned: z.boolean() }).readonly(),
    seen: z
      .object({ starredRunId: z.string().nullable(), ownedRunId: z.string().nullable() })
      .readonly(),
    status: z.enum(['active', 'gone']),
    goneAt: isoDateTime.nullable(),
  })
  .readonly();

export const syncStateSchema: z.ZodType<SyncState> = z
  .object({
    key: z.enum(['starred', 'owned', 'lists', 'gist']),
    phase: z.enum(['idle', 'running', 'error']),
    mode: z.enum(['full', 'incremental']).nullable(),
    runId: z.string().max(100).nullable(),
    nextUrl: z.string().max(REPO_FIELD_CAPS.url).nullable(),
    // Added in P2 part B, before v1 was released: rows written without it read as no checkpoint.
    checkpointAt: isoDateTime.nullable().default(null),
    highWaterMark: isoDateTime.nullable(),
    etag: z.string().nullable(),
    lastFullAt: isoDateTime.nullable(),
    lastSuccessAt: isoDateTime.nullable(),
    lastError: z
      .object({ code: z.string(), message: z.string(), at: isoDateTime })
      .readonly()
      .nullable(),
    // Added by the Phase 2 review fixes, before v1 was released: rows without it read as 0.
    skippedItems: z.number().int().nonnegative().default(0),
    secondaryLimits: z.number().int().nonnegative().default(0),
  })
  .readonly();

/** A non-extractable AES-GCM key that can encrypt and decrypt, as WebCrypto made it. */
function isObfuscationKey(value: unknown): value is CryptoKey {
  return (
    typeof CryptoKey !== 'undefined' &&
    value instanceof CryptoKey &&
    value.algorithm.name === 'AES-GCM' &&
    !value.extractable &&
    value.usages.includes('encrypt') &&
    value.usages.includes('decrypt')
  );
}

export const metaEntrySchema: z.ZodType<MetaEntry> = z.discriminatedUnion('key', [
  z.object({ key: z.literal('deviceId'), value: z.string().min(1) }).readonly(),
  z
    .object({
      key: z.literal('schema'),
      value: z
        .object({ version: z.number().int().positive(), validatedAt: isoDateTime })
        .readonly(),
    })
    .readonly(),
  z
    .object({ key: z.literal('obfuscationKey'), value: z.custom<CryptoKey>(isObfuscationKey) })
    .readonly(),
  z
    .object({ key: z.literal('syncAccount'), value: z.string().min(1).max(REPO_FIELD_CAPS.login) })
    .readonly(),
  z.object({ key: z.literal('lastStamp'), value: isoDateTime }).readonly(),
]);

/** At most this many commits ahead or behind are kept; GitHub's compare counts stay far below. */
export const FORK_COUNT_MAX = 10_000_000;

/** A row of `forkStatus` (version 7): GitHub-derived, so it is validated on every write. */
export const forkStatusRecordSchema: z.ZodType<ForkStatus> = z
  .object({
    repoId: z.number().int().positive(),
    fullName: z.string().min(3).max(REPO_FIELD_CAPS.fullName),
    parentFullName: z.string().min(3).max(REPO_FIELD_CAPS.fullName).nullable(),
    parentKey: z.string().min(3).max(REPO_FIELD_CAPS.fullName).nullable(),
    state: z.enum(['identical', 'ahead', 'behind', 'diverged']).nullable(),
    aheadBy: z.number().int().min(0).max(FORK_COUNT_MAX),
    behindBy: z.number().int().min(0).max(FORK_COUNT_MAX),
    checkedAt: isoDateTime,
    // Security review LOW-3 (round 3): the last try, a failed one too; no index, so still v7.
    attemptedAt: isoDateTime.optional(),
  })
  .readonly();

/** The state of a sync source that has never run. */
export function initialSyncState(key: SyncKey): SyncState {
  return {
    key,
    phase: 'idle',
    mode: null,
    runId: null,
    nextUrl: null,
    checkpointAt: null,
    highWaterMark: null,
    etag: null,
    lastFullAt: null,
    lastSuccessAt: null,
    lastError: null,
    skippedItems: 0,
    secondaryLimits: 0,
  };
}
