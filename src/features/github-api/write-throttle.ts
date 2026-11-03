// The shared write bucket (T7.23, PRD 3.8). Stub: specified by write-throttle.test.ts.
import type { LockStorage, SyncLock } from '@/features/corpus/sync-lock';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { GitHubApiError } from './errors';
import type { WriteBudget } from './write-budget';

export const WRITE_THROTTLE_KEY = 'throttle.writes';
export const WRITE_LOCK_NAME = 'github-writes';
export const WRITE_LOCK_KEY = 'throttle.lock';

export type Acquired =
  | { readonly granted: true; readonly at: number }
  | { readonly granted: false; readonly retryAt: number };

export type TakeOutcome =
  | { readonly kind: 'granted'; readonly at: number }
  | { readonly kind: 'deferred'; readonly retryAt: number }
  | { readonly kind: 'aborted' };

export interface TakeOptions {
  readonly maxWaitMs?: number;
  readonly signal?: AbortSignal | undefined;
}

export interface WriteThrottle {
  readonly acquire: () => Promise<Acquired>;
  readonly take: (options?: TakeOptions) => Promise<TakeOutcome>;
  readonly report: (outcome: Result<unknown, GitHubApiError>) => Promise<void>;
  readonly nextSlotAt: () => Promise<number>;
  readonly estimateDoneAt: (count: number) => Promise<number>;
}

export interface WriteThrottleOptions {
  readonly storage?: LockStorage;
  readonly lock?: SyncLock;
  readonly clock?: Clock;
  readonly wait?: ((ms: number) => Promise<void>) | undefined;
  readonly budget?: WriteBudget;
  readonly logger?: Logger;
}

export const createWriteThrottle: (options?: WriteThrottleOptions) => WriteThrottle = () => {
  return {
    acquire: () => Promise.resolve({ granted: false, retryAt: 0 }),
    take: () => Promise.resolve({ kind: 'aborted' }),
    report: () => Promise.resolve(),
    nextSlotAt: () => Promise.resolve(0),
    estimateDoneAt: () => Promise.resolve(0),
  };
};

export function getWriteThrottle(): WriteThrottle {
  return createWriteThrottle();
}
