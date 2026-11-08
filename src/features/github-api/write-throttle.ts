// The shared write bucket (T7.23, PRD 3.4 `throttle.writes`, 3.8, R28): one budget
// (write-budget.ts) for every GitHub write of this browser profile. Its state lives in
// storage.local, so a stopped service worker comes back to the same budget, and it changes only
// under a lock across contexts (corpus/sync-lock.ts: Web Locks, else a lease under
// `throttle.lock`), so the worker's import and the dashboard's unstar never take a slot twice.
// `acquire` takes a slot when one is free, or says when the next one is; `take` waits for it in
// place up to `maxWaitMs` (a page waits; the service worker, which must not sleep for minutes,
// defers to an alarm), and an abort ends that wait at once. `report` turns a rate limit answer
// into a pause for every writer, and a success clears the secondary strikes; `reportingWrites`
// wraps a client so that each PUT and DELETE reports its answer by itself. A damaged state starts
// afresh with a warning (PRD 3.4).
import { browser } from 'wxt/browser';
import { createSyncLock, type LockStorage, type SyncLock } from '@/features/corpus/sync-lock';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import { GitHubRateLimitError, GitHubSecondaryRateLimitError, type GitHubApiError } from './errors';
import type { GitHubClient } from './http-client';
import {
  EMPTY_THROTTLE_STATE,
  WRITE_BUDGET,
  clampToClock,
  estimateDoneAt,
  nextSlot,
  throttleStateSchema,
  withGrant,
  withPrimaryLimit,
  withSecondaryLimit,
  withSuccess,
  type ThrottleState,
  type WriteBudget,
} from './write-budget';

export const WRITE_THROTTLE_KEY = 'throttle.writes';
export const WRITE_LOCK_NAME = 'github-writes';
export const WRITE_LOCK_KEY = 'throttle.lock';
/** How long a context waits before it asks again for the lock another context holds. */
export const LOCK_RETRY_MS = 25;
/** How often it asks before it answers "later" (about five seconds). */
const LOCK_ATTEMPTS = 200;

export type Acquired =
  | { readonly granted: true; readonly at: number }
  | { readonly granted: false; readonly retryAt: number };

export type TakeOutcome =
  | { readonly kind: 'granted'; readonly at: number }
  /** The next slot is further away than `maxWaitMs`: nothing was taken. */
  | { readonly kind: 'deferred'; readonly retryAt: number }
  | { readonly kind: 'aborted' };

export interface TakeOptions {
  /** The longest wait done in place; unlimited by default. */
  readonly maxWaitMs?: number;
  readonly signal?: AbortSignal | undefined;
  /** Before each wait done in place: when its slot is due, and the wait (code review M6). */
  readonly onWait?: ((retryAt: number, waitMs: number) => void) | undefined;
}

export interface WriteThrottle {
  /** Takes one write slot now, or answers when the next one is free (nothing is taken). */
  readonly acquire: () => Promise<Acquired>;
  /** Takes a slot, waiting for it in place while each wait is at most `maxWaitMs`. */
  readonly take: (options?: TakeOptions) => Promise<TakeOutcome>;
  /** After a write: a rate limit pauses every writer; a success clears the secondary strikes. */
  readonly report: (outcome: Result<unknown, GitHubApiError>) => Promise<void>;
  /** When the next write may start. */
  readonly nextSlotAt: () => Promise<number>;
  /** When the last of the next `count` writes could start (the estimate of PRD 3.8). */
  readonly estimateDoneAt: (count: number) => Promise<number>;
  /** How long from now, on the bucket's own clock, until the last of `count` writes could start. */
  readonly estimateWaitMs: (count: number) => Promise<number>;
}

export interface WriteThrottleOptions {
  /** `browser.storage.local` by default. */
  readonly storage?: LockStorage;
  /** Web Locks `github-writes`, else a lease under `throttle.lock`, by default. */
  readonly lock?: SyncLock;
  readonly clock?: Clock | undefined;
  /** A real timer by default. */
  readonly wait?: ((ms: number) => Promise<void>) | undefined;
  readonly budget?: WriteBudget;
  readonly logger?: Logger | undefined;
}

interface Context {
  readonly storage: LockStorage;
  readonly lock: SyncLock;
  readonly clock: Clock;
  readonly wait: (ms: number) => Promise<void>;
  readonly budget: WriteBudget;
  readonly log: Logger;
}

function waitFor(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function readState(ctx: Context): Promise<ThrottleState> {
  const stored = (await ctx.storage.get(WRITE_THROTTLE_KEY))[WRITE_THROTTLE_KEY];
  if (stored === undefined) {
    return EMPTY_THROTTLE_STATE;
  }
  const parsed = throttleStateSchema.safeParse(stored);
  if (parsed.success) {
    return parsed.data;
  }
  ctx.log.warn('The stored write budget was damaged and starts afresh.', {
    key: WRITE_THROTTLE_KEY,
  });
  return EMPTY_THROTTLE_STATE;
}

/** Runs `task` under the lock; null when another context kept the lock all along. */
async function locked<T>(
  ctx: Context,
  task: () => Promise<T>,
): Promise<{ readonly value: T } | null> {
  for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt += 1) {
    const outcome = await ctx.lock.runExclusive(task);
    if (outcome.acquired) {
      return { value: outcome.value };
    }
    await ctx.wait(LOCK_RETRY_MS);
  }
  ctx.log.warn('The write budget lock stayed taken.', { key: WRITE_LOCK_KEY });
  return null;
}

/** "Later": the lock or the storage failed, so no slot was taken. */
function later(ctx: Context): Acquired {
  return { granted: false, retryAt: ctx.clock.now() + Math.max(ctx.budget.minIntervalMs, 1) };
}

/** Under the lock: the stored state clamped to the clock, kept when it changed (review L-6). */
async function readClamped(ctx: Context, now: number): Promise<ThrottleState> {
  const read = await readState(ctx);
  const state = clampToClock(read, now);
  if (state !== read) {
    await ctx.storage.set({ [WRITE_THROTTLE_KEY]: state });
  }
  return state;
}

async function acquire(ctx: Context): Promise<Acquired> {
  try {
    const outcome = await locked(ctx, async (): Promise<Acquired> => {
      const now = ctx.clock.now();
      const state = await readClamped(ctx, now);
      const slot = nextSlot(state, now, ctx.budget);
      if (slot > now) {
        return { granted: false, retryAt: slot };
      }
      await ctx.storage.set({ [WRITE_THROTTLE_KEY]: withGrant(state, now) });
      return { granted: true, at: now };
    });
    return outcome?.value ?? later(ctx);
  } catch {
    ctx.log.warn('The write budget could not be read or kept.', { key: WRITE_THROTTLE_KEY });
    return later(ctx);
  }
}

/** Code review L14: `maxWaitMs` bounds the whole wait, from the first ask to the slot. */
async function take(ctx: Context, options: TakeOptions): Promise<TakeOutcome> {
  const deadline = ctx.clock.now() + (options.maxWaitMs ?? Number.POSITIVE_INFINITY);
  for (;;) {
    if (options.signal?.aborted === true) {
      return { kind: 'aborted' };
    }
    const acquired = await acquire(ctx);
    if (acquired.granted) {
      return { kind: 'granted', at: acquired.at };
    }
    const delay = Math.max(0, acquired.retryAt - ctx.clock.now());
    if (acquired.retryAt > deadline) {
      return { kind: 'deferred', retryAt: acquired.retryAt };
    }
    options.onWait?.(acquired.retryAt, delay);
    await abortableWait(ctx, delay, options.signal);
  }
}

/** Waits `ms`, or less when `signal` aborts first; the timer itself runs out unheard. */
function abortableWait(ctx: Context, ms: number, signal: AbortSignal | undefined): Promise<void> {
  if (signal === undefined) {
    return ctx.wait(ms);
  }
  return new Promise((resolve) => {
    const done = () => {
      signal.removeEventListener('abort', done);
      resolve();
    };
    signal.addEventListener('abort', done, { once: true });
    void ctx.wait(ms).then(done, done);
  });
}

function afterAnswer(
  state: ThrottleState,
  now: number,
  outcome: Result<unknown, GitHubApiError>,
): ThrottleState {
  if (outcome.success) {
    return withSuccess(state);
  }
  const { error } = outcome;
  if (error instanceof GitHubSecondaryRateLimitError) {
    return withSecondaryLimit(state, now, error.retryAfterMs);
  }
  return error instanceof GitHubRateLimitError
    ? withPrimaryLimit(state, now, error.resetAt)
    : state;
}

async function report(ctx: Context, outcome: Result<unknown, GitHubApiError>): Promise<void> {
  try {
    await locked(ctx, async () => {
      const now = ctx.clock.now();
      const state = await readClamped(ctx, now);
      const next = afterAnswer(state, now, outcome);
      if (next !== state) {
        await ctx.storage.set({ [WRITE_THROTTLE_KEY]: next });
      }
    });
  } catch {
    ctx.log.warn('A rate limit answer could not be kept in the write budget.', {
      key: WRITE_THROTTLE_KEY,
    });
  }
}

function contextOf(options: WriteThrottleOptions): Context {
  const storage = options.storage ?? browser.storage.local;
  const clock = options.clock ?? systemClock;
  const lock =
    options.lock ?? createSyncLock({ name: WRITE_LOCK_NAME, key: WRITE_LOCK_KEY, storage, clock });
  return {
    storage,
    lock,
    clock,
    wait: options.wait ?? waitFor,
    budget: options.budget ?? WRITE_BUDGET,
    log: options.logger ?? sharedLogger,
  };
}

export function createWriteThrottle(options: WriteThrottleOptions = {}): WriteThrottle {
  const ctx = contextOf(options);
  return {
    acquire: () => acquire(ctx),
    take: (takeOptions = {}) => take(ctx, takeOptions),
    report: (outcome) => report(ctx, outcome),
    nextSlotAt: async () => nextSlot(await readState(ctx), ctx.clock.now(), ctx.budget),
    estimateDoneAt: async (count) =>
      estimateDoneAt(await readState(ctx), ctx.clock.now(), count, ctx.budget),
    estimateWaitMs: async (count) => {
      const state = await readState(ctx);
      const now = ctx.clock.now();
      return estimateDoneAt(state, now, count, ctx.budget) - now;
    },
  };
}

let shared: WriteThrottle | null = null;

/** The one write bucket of this context, on storage.local, the system clock and real timers. */
export function getWriteThrottle(): WriteThrottle {
  shared ??= createWriteThrottle();
  return shared;
}

/**
 * `client` with every PUT and DELETE reporting its answer to `throttle` (a GET never does), for a
 * runner that takes its slots elsewhere and must not change how it sends (bulk/unstar-runner.ts).
 */
export function reportingWrites(client: GitHubClient, throttle: WriteThrottle): GitHubClient {
  return {
    ...client,
    getStatus: async (pathOrUrl, accepted, options) => {
      const result = await client.getStatus(pathOrUrl, accepted, options);
      if (options?.method === 'PUT' || options?.method === 'DELETE') {
        await throttle.report(result);
      }
      return result;
    },
  };
}
