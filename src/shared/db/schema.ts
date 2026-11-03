import type { Transaction } from 'dexie';
import { z } from 'zod';
import type { MetaEntry, Repo, SyncKey, SyncState } from './types';

export const DB_NAME = 'repo-organizer';

export interface DbVersion {
  readonly version: number;
  readonly stores: Readonly<Record<string, string | null>>;
  readonly upgrade?: (transaction: Transaction) => Promise<void>;
}

export const DB_VERSIONS: readonly DbVersion[] = [];

export const repoRecordSchema: z.ZodType<Repo> = z.never();
export const syncStateSchema: z.ZodType<SyncState> = z.never();
export const metaEntrySchema: z.ZodType<MetaEntry> = z.never();

export function initialSyncState(key: SyncKey): SyncState {
  throw new Error(`not implemented: ${key}`);
}
