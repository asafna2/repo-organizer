// The IndexedDB layout (PRD 3.4) and the Zod schemas of its records. Stores validate with these
// schemas when they write (PRD 3.4: reads are trusted for speed; a full check runs after each
// migration).
import type { Transaction } from 'dexie';
import { z } from 'zod';
import type { MetaEntry, Repo, SyncKey, SyncState } from './types';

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
];

const isoDateTime = z.iso.datetime();

export const repoRecordSchema: z.ZodType<Repo> = z
  .object({
    id: z.number().int().positive(),
    // Gate G6 interim default (spike not run yet): the node id may be missing until P9 backfills.
    nodeId: z.string().min(1).nullable(),
    fullName: z.string().min(3),
    ownerLogin: z.string().min(1),
    htmlUrl: z.url({ protocol: /^https?$/ }),
    description: z.string().nullable(),
    topics: z.array(z.string()).readonly(),
    language: z.string().nullable(),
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
    runId: z.string().nullable(),
    nextUrl: z.string().nullable(),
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
]);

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
