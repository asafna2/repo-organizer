import type { RepoOrganizerDb } from '@/shared/db/db';
import type { IsoDateTime, Repo } from '@/shared/db/types';
import type { Logger } from '@/shared/logger';

export interface PutManyResult {
  readonly written: number;
  readonly skipped: number;
}

export interface RepoStore {
  readonly findAll: () => Promise<readonly Repo[]>;
  readonly findById: (id: number) => Promise<Repo | null>;
  readonly findByIds: (ids: readonly number[]) => Promise<ReadonlyMap<number, Repo>>;
  readonly count: () => Promise<number>;
  readonly list: (offset: number, limit: number) => Promise<readonly Repo[]>;
  readonly newestStarredAt: (runId: string) => Promise<IsoDateTime | null>;
  readonly putMany: (records: readonly Repo[]) => Promise<PutManyResult>;
  readonly deleteMany: (ids: readonly number[]) => Promise<void>;
}

export function createRepoStore(db: RepoOrganizerDb, log?: Logger): RepoStore {
  throw new Error(`not implemented: ${typeof db} ${typeof log}`);
}
