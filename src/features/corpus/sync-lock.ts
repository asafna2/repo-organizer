import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';

export const SYNC_LOCK_NAME = 'corpus-sync';
export const SYNC_LOCK_KEY = 'sync.lock';
export const SYNC_LOCK_TTL_MS = 2 * 60_000;

export interface LockLease {
  readonly renew: () => Promise<void>;
}

export type LockOutcome<T> =
  { readonly acquired: true; readonly value: T } | { readonly acquired: false };

export interface SyncLock {
  readonly runExclusive: <T>(task: (lease: LockLease) => Promise<T>) => Promise<LockOutcome<T>>;
}

export interface WebLocks {
  readonly request: <T>(
    name: string,
    options: { readonly ifAvailable: boolean },
    callback: (lock: unknown) => Promise<T>,
  ) => Promise<T>;
}

export interface LockStorage {
  readonly get: (keys: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
  readonly remove: (keys: string) => Promise<void>;
}

export interface SyncLockOptions {
  readonly name?: string;
  readonly locks?: WebLocks | null;
  readonly storage?: LockStorage;
  readonly clock?: Clock;
  readonly ttlMs?: number;
  readonly owner?: string;
  readonly settle?: () => Promise<void>;
  readonly logger?: Logger;
}

export function createSyncLock(options: SyncLockOptions = {}): SyncLock {
  throw new Error(`not implemented: ${typeof options}`);
}
