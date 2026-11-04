// The corpus sync lock (PRD 3.5): one sync at a time across the service worker and the
// dashboard. The lock is `navigator.locks.request('corpus-sync', { ifAvailable: true })` (A19),
// which the browser frees by itself when the holder's context dies. Where Web Locks are missing,
// a lease `{ owner, runId, expiresAt }` in storage.local (`sync.lock`) stands in: a holder renews
// it after every page, and a lease left by a stopped worker expires after its TTL. Other jobs
// that must run alone (the bulk unstar of Phase 6, the GitHub write bucket and the owner import
// of T7.23) pass a lock name and a lease key of their own.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { systemClock, type Clock } from '@/shared/time/clock';

export const SYNC_LOCK_NAME = 'corpus-sync';
export const SYNC_LOCK_KEY = 'sync.lock';
/** The fallback lease lasts this long unless renewed; a sync renews it after every page. */
export const SYNC_LOCK_TTL_MS = 2 * 60_000;
/** The fallback waits this long after writing its lease before reading it back. */
export const SYNC_LOCK_SETTLE_MS = 50;

export interface LockLease {
  /** Extends the fallback lease by the TTL; nothing to do with Web Locks. */
  readonly renew: () => Promise<void>;
}

export type LockOutcome<T> =
  { readonly acquired: true; readonly value: T } | { readonly acquired: false };

export interface SyncLock {
  /**
   * Runs `task` while holding the lock and frees it afterwards, even when the task throws (the
   * error is passed on). Answers `{ acquired: false }` at once when another run holds the lock.
   */
  readonly runExclusive: <T>(task: (lease: LockLease) => Promise<T>) => Promise<LockOutcome<T>>;
}

/** The part of `navigator.locks` the lock uses. */
export interface WebLocks {
  readonly request: <T>(
    name: string,
    options: { readonly ifAvailable: boolean },
    callback: (lock: unknown) => Promise<T>,
  ) => Promise<T>;
}

/** The part of `browser.storage.local` the fallback uses. */
export interface LockStorage {
  readonly get: (keys: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
  readonly remove: (keys: string) => Promise<void>;
}

export interface SyncLockOptions {
  /** The Web Locks name; `corpus-sync` by default. */
  readonly name?: string;
  /** The storage.local key of the fallback lease; `sync.lock` by default. */
  readonly key?: string;
  /** `navigator.locks` by default; null uses the storage fallback. */
  readonly locks?: WebLocks | null;
  /** `browser.storage.local` by default. */
  readonly storage?: LockStorage;
  readonly clock?: Clock;
  readonly ttlMs?: number;
  /** This context's id in the lease; random by default. */
  readonly owner?: string;
  /** The wait between writing the lease and reading it back. */
  readonly settle?: () => Promise<void>;
  /** How often the holder renews the lease on a timer; a third of the TTL by default (L7). */
  readonly renewEveryMs?: number;
  readonly logger?: Logger;
}

const leaseSchema = z.strictObject({
  owner: z.string().min(1).max(100),
  runId: z.string().min(1).max(100),
  expiresAt: z.number().int(),
});
type Lease = z.output<typeof leaseSchema>;

const NO_RENEW: LockLease = { renew: () => Promise.resolve() };

function defaultLocks(): WebLocks | null {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (locks === undefined) {
    return null;
  }
  return {
    request: async (name, options, callback) => await locks.request(name, options, callback),
  };
}

function waitMs(ms: number): () => Promise<void> {
  return () =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
}

async function withWebLocks<T>(
  locks: WebLocks,
  name: string,
  task: (lease: LockLease) => Promise<T>,
): Promise<LockOutcome<T>> {
  return locks.request(name, { ifAvailable: true }, async (lock): Promise<LockOutcome<T>> => {
    if (lock === null) {
      return { acquired: false };
    }
    return { acquired: true, value: await task(NO_RENEW) };
  });
}

interface Fallback {
  /** The storage.local key of the lease. */
  readonly key: string;
  readonly storage: LockStorage;
  readonly clock: Clock;
  readonly ttlMs: number;
  readonly owner: string;
  readonly settle: () => Promise<void>;
  readonly renewEveryMs: number;
  readonly log: Logger;
}

async function readLease(fallback: Fallback): Promise<Lease | null> {
  const stored = (await fallback.storage.get(fallback.key))[fallback.key];
  if (stored === undefined) {
    return null;
  }
  const parsed = leaseSchema.safeParse(stored);
  if (!parsed.success) {
    fallback.log.warn('The stored sync lock was damaged and was ignored.', { key: fallback.key });
    return null;
  }
  return parsed.data;
}

/**
 * A lease of another holder that still counts. One that expires further away than one TTL was
 * written by a clock that ran ahead or by someone else, and is stale (security review L5).
 */
function isLive(fallback: Fallback, lease: Lease, now: number): boolean {
  if (lease.expiresAt > now + fallback.ttlMs) {
    fallback.log.warn('A sync lock lease expired too far ahead and was ignored.', {
      key: fallback.key,
    });
    return false;
  }
  return lease.expiresAt > now;
}

/** storage.local has no compare-and-set: write, wait, read back; the last writer wins. */
async function acquireLease(fallback: Fallback): Promise<Lease | null> {
  const now = fallback.clock.now();
  const current = await readLease(fallback);
  if (current !== null && isLive(fallback, current, now)) {
    return null;
  }
  const lease = {
    owner: fallback.owner,
    runId: crypto.randomUUID(),
    expiresAt: now + fallback.ttlMs,
  };
  await fallback.storage.set({ [fallback.key]: lease });
  await fallback.settle();
  const after = await readLease(fallback);
  return after?.runId === lease.runId ? lease : null;
}

function leaseHandle(fallback: Fallback, lease: Lease): LockLease {
  return {
    renew: async () => {
      const current = await readLease(fallback);
      if (current?.runId === lease.runId) {
        const expiresAt = fallback.clock.now() + fallback.ttlMs;
        await fallback.storage.set({ [fallback.key]: { ...lease, expiresAt } });
      }
    },
  };
}

async function releaseLease(fallback: Fallback, lease: Lease): Promise<void> {
  const current = await readLease(fallback);
  if (current?.runId === lease.runId) {
    await fallback.storage.remove(fallback.key);
  }
}

function fallbackLock(fallback: Fallback): SyncLock {
  // Runs of this context never overlap, even before the lease reaches storage.
  let holding = false;
  return {
    runExclusive: async (task) => {
      if (holding) {
        return { acquired: false };
      }
      holding = true;
      try {
        const lease = await acquireLease(fallback);
        if (lease === null) {
          return { acquired: false };
        }
        const handle = leaseHandle(fallback, lease);
        // Steps without pages (reconcile, the purge, in-place waits) keep the lease alive (L7).
        const timer = setInterval(() => {
          handle.renew().catch(() => {
            fallback.log.warn('The sync lock lease could not be renewed.', { key: fallback.key });
          });
        }, fallback.renewEveryMs);
        try {
          return { acquired: true, value: await task(handle) };
        } finally {
          clearInterval(timer);
          await releaseLease(fallback, lease);
        }
      } finally {
        holding = false;
      }
    },
  };
}

export function createSyncLock(options: SyncLockOptions = {}): SyncLock {
  const locks = options.locks === undefined ? defaultLocks() : options.locks;
  if (locks !== null) {
    const name = options.name ?? SYNC_LOCK_NAME;
    return { runExclusive: (task) => withWebLocks(locks, name, task) };
  }
  const ttlMs = options.ttlMs ?? SYNC_LOCK_TTL_MS;
  return fallbackLock({
    key: options.key ?? SYNC_LOCK_KEY,
    storage: options.storage ?? browser.storage.local,
    clock: options.clock ?? systemClock,
    ttlMs,
    owner: options.owner ?? crypto.randomUUID(),
    settle: options.settle ?? waitMs(SYNC_LOCK_SETTLE_MS),
    renewEveryMs: options.renewEveryMs ?? Math.max(1000, Math.floor(ttlMs / 3)),
    log: options.logger ?? sharedLogger,
  });
}
