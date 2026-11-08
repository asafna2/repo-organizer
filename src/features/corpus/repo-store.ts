// The `repos` table (PRD 3.3, 3.4). Only the sync engine writes it, and every write is validated
// with Zod (reads are trusted for speed, PRD 3.4). Booleans are not indexed (A29), so scans by
// source or status run in memory; 10,000 records are a few milliseconds.
import { parseEach } from '@/features/github-api/schemas';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { repoRecordSchema } from '@/shared/db/schema';
import type { IsoDateTime, Repo } from '@/shared/db/types';
import { logger as sharedLogger, type Logger } from '@/shared/logger';

export interface PutManyResult {
  readonly written: number;
  /** Records that failed validation; they are logged by index and field path, never by value. */
  readonly skipped: number;
  /** The ids of the skipped records, so a sync can tell which repositories were not written. */
  readonly skippedIds: readonly number[];
}

export interface RepoStore {
  /** Every record, in id order. */
  readonly findAll: () => Promise<readonly Repo[]>;
  readonly findById: (id: number) => Promise<Repo | null>;
  /** The stored records among `ids`, by id; missing ids are left out. */
  readonly findByIds: (ids: readonly number[]) => Promise<ReadonlyMap<number, Repo>>;
  readonly count: () => Promise<number>;
  /** A page of records in id order: `offset` skipped, at most `limit` returned. */
  readonly list: (offset: number, limit: number) => Promise<readonly Repo[]>;
  /**
   * The total and one page in id order, read in one transaction: the ids above `afterId` when
   * given (stable while a sync writes, review L10), then `offset` skipped, at most `limit`.
   */
  readonly page: (query: PageQuery) => Promise<RepoPageSnapshot>;
  /** The newest `starredAt` among the records that the sync run `runId` saw starred. */
  readonly newestStarredAt: (runId: string) => Promise<IsoDateTime | null>;
  /** Validates each record and writes the valid ones (insert or replace by id). */
  readonly putMany: (records: readonly Repo[]) => Promise<PutManyResult>;
  readonly deleteMany: (ids: readonly number[]) => Promise<void>;
}

export interface PageQuery {
  readonly offset: number;
  readonly limit: number;
  readonly afterId?: number | undefined;
}

export interface RepoPageSnapshot {
  readonly total: number;
  readonly items: readonly Repo[];
}

/** The later of two ISO instants; null when both are null. */
export function laterOf(a: IsoDateTime | null, b: IsoDateTime | null): IsoDateTime | null {
  if (a === null || b === null) {
    return a ?? b;
  }
  return Date.parse(b) > Date.parse(a) ? b : a;
}

export function createRepoStore(db: RepoOrganizerDb, log: Logger = sharedLogger): RepoStore {
  return {
    findAll: () => db.repos.toArray(),
    findById: async (id) => (await db.repos.get(id)) ?? null,
    findByIds: async (ids) => {
      const found = await db.repos.bulkGet([...ids]);
      return new Map(
        found.flatMap((repo) => (repo === undefined ? [] : [[repo.id, repo] as const])),
      );
    },
    count: () => db.repos.count(),
    list: (offset, limit) => db.repos.toCollection().offset(offset).limit(limit).toArray(),
    page: ({ offset, limit, afterId }) =>
      db.transaction('r', db.repos, async () => {
        const rows =
          afterId === undefined ? db.repos.toCollection() : db.repos.where('id').above(afterId);
        const items = await rows.offset(offset).limit(limit).toArray();
        return { total: await db.repos.count(), items };
      }),
    newestStarredAt: async (runId) => {
      const seen = await db.repos.filter((repo) => repo.seen.starredRunId === runId).toArray();
      return seen.reduce<IsoDateTime | null>(
        (newest, repo) => laterOf(newest, repo.starredAt),
        null,
      );
    },
    putMany: async (records) => {
      const { valid, invalid } = parseEach(repoRecordSchema, records);
      if (invalid.length > 0) {
        log.warn('Skipped repository records that failed validation.', {
          count: invalid.length,
          items: invalid,
        });
      }
      await db.repos.bulkPut([...valid]);
      const skippedIds = invalid.flatMap(({ index }) => {
        const id = records[index]?.id;
        return id === undefined ? [] : [id];
      });
      return { written: valid.length, skipped: invalid.length, skippedIds };
    },
    deleteMany: (ids) => db.repos.bulkDelete([...ids]),
  };
}
