import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { manualClock } from '@/shared/time/clock';
import {
  SYNC_LOCK_KEY,
  SYNC_LOCK_TTL_MS,
  createSyncLock,
  type LockStorage,
  type SyncLockOptions,
} from './sync-lock';

const NOW = Date.parse('2026-11-03T10:00:00Z');

/** A promise and the function that settles it, to hold a task open. */
function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function lockName(): string {
  return `corpus-sync-test-${crypto.randomUUID()}`;
}

/** The storage fallback: no Web Locks, the fake storage.local, a manual clock, no settle wait. */
function fallbackLock(overrides: Partial<SyncLockOptions> = {}) {
  return createSyncLock({
    locks: null,
    storage: fakeBrowser.storage.local,
    clock: manualClock(NOW),
    settle: () => Promise.resolve(),
    ...overrides,
  });
}

async function storedLease(): Promise<unknown> {
  return (await fakeBrowser.storage.local.get(SYNC_LOCK_KEY))[SYNC_LOCK_KEY];
}

describe('createSyncLock with Web Locks', () => {
  it('lets only one of two concurrent runs proceed, and frees the lock afterwards', async () => {
    const name = lockName();
    const first = createSyncLock({ name });
    const second = createSyncLock({ name });
    const hold = deferred();
    const task = vi.fn(async () => {
      await hold.promise;
      return 'first';
    });

    const running = first.runExclusive(task);
    await vi.waitFor(() => {
      expect(task).toHaveBeenCalledTimes(1);
    });
    const rejected = await second.runExclusive(() => Promise.resolve('second'));
    hold.resolve();

    expect(rejected).toEqual({ acquired: false });
    expect(await running).toEqual({ acquired: true, value: 'first' });
    expect(await second.runExclusive(() => Promise.resolve('later'))).toEqual({
      acquired: true,
      value: 'later',
    });
  });

  it('frees the lock when the task throws, and passes the error on', async () => {
    const lock = createSyncLock({ name: lockName() });

    await expect(lock.runExclusive(() => Promise.reject(new Error('boom')))).rejects.toThrow(
      'boom',
    );
    expect(await lock.runExclusive(() => Promise.resolve(1))).toEqual({ acquired: true, value: 1 });
  });

  it('writes no storage lease while Web Locks are available', async () => {
    const lock = createSyncLock({ name: lockName(), storage: fakeBrowser.storage.local });

    await lock.runExclusive(async () => {
      expect(await storedLease()).toBeUndefined();
    });
  });
});

describe('createSyncLock with the storage fallback (TTL)', () => {
  it('lets only one of two concurrent runs proceed', async () => {
    const hold = deferred();
    const first = fallbackLock();
    const second = fallbackLock();

    const running = first.runExclusive(() => hold.promise.then(() => 'first'));
    await vi.waitFor(async () => {
      expect(await storedLease()).toBeDefined();
    });
    const rejected = await second.runExclusive(() => Promise.resolve('second'));
    hold.resolve();

    expect(rejected).toEqual({ acquired: false });
    expect(await running).toEqual({ acquired: true, value: 'first' });
    expect(await storedLease()).toBeUndefined();
  });

  it('settles a race in which both runs saw no lease: the last write wins', async () => {
    let waiting: readonly (() => void)[] = [];
    const settle = () =>
      new Promise<void>((resolve) => {
        waiting = [...waiting, resolve];
        if (waiting.length === 2) {
          waiting.forEach((release) => {
            release();
          });
        }
      });
    const first = fallbackLock({ settle });
    const second = fallbackLock({ settle });

    const results = await Promise.all([
      first.runExclusive(() => Promise.resolve('first')),
      second.runExclusive(() => Promise.resolve('second')),
    ]);

    expect(results.filter((result) => result.acquired)).toHaveLength(1);
  });

  it('refuses a second run from the same context while the first holds the lock', async () => {
    const hold = deferred();
    const lock = fallbackLock();

    const running = lock.runExclusive(() => hold.promise);
    const rejected = await lock.runExclusive(() => Promise.resolve());
    hold.resolve();
    await running;

    expect(rejected).toEqual({ acquired: false });
  });

  it('takes over a lease whose TTL has passed (its worker was stopped)', async () => {
    await fakeBrowser.storage.local.set({
      [SYNC_LOCK_KEY]: { owner: 'stopped-worker', runId: 'lease-1', expiresAt: NOW - 1 },
    });

    expect(await fallbackLock().runExclusive(() => Promise.resolve('taken'))).toEqual({
      acquired: true,
      value: 'taken',
    });
  });

  it('waits for an unexpired lease of another context until its TTL passes', async () => {
    const clock = manualClock(NOW);
    await fakeBrowser.storage.local.set({
      [SYNC_LOCK_KEY]: { owner: 'other', runId: 'lease-2', expiresAt: NOW + SYNC_LOCK_TTL_MS },
    });
    const lock = fallbackLock({ clock });

    expect(await lock.runExclusive(() => Promise.resolve())).toEqual({ acquired: false });
    clock.advance(SYNC_LOCK_TTL_MS + 1);
    expect((await lock.runExclusive(() => Promise.resolve())).acquired).toBe(true);
  });

  it('treats a damaged lease as no lease', async () => {
    await fakeBrowser.storage.local.set({ [SYNC_LOCK_KEY]: { owner: 7 } });

    expect((await fallbackLock().runExclusive(() => Promise.resolve())).acquired).toBe(true);
  });

  it('renews its own lease and never overwrites a lease it lost', async () => {
    const clock = manualClock(NOW);
    const lock = fallbackLock({ clock, owner: 'me' });

    await lock.runExclusive(async (lease) => {
      clock.advance(60_000);
      await lease.renew();
      expect(await storedLease()).toMatchObject({
        owner: 'me',
        expiresAt: NOW + 60_000 + SYNC_LOCK_TTL_MS,
      });
      await fakeBrowser.storage.local.set({
        [SYNC_LOCK_KEY]: { owner: 'thief', runId: 'lease-x', expiresAt: NOW + 1e9 },
      });
      await lease.renew();
    });

    expect(await storedLease()).toMatchObject({ owner: 'thief' });
  });

  it('frees the lease when the task throws', async () => {
    const lock = fallbackLock();

    await expect(lock.runExclusive(() => Promise.reject(new Error('boom')))).rejects.toThrow();
    expect(await storedLease()).toBeUndefined();
    expect((await lock.runExclusive(() => Promise.resolve())).acquired).toBe(true);
  });

  it('works with only a storage area: system clock, default TTL and settle wait', async () => {
    const storage: LockStorage = fakeBrowser.storage.local;
    const lock = createSyncLock({ locks: null, storage });

    expect(await lock.runExclusive(() => Promise.resolve('ok'))).toEqual({
      acquired: true,
      value: 'ok',
    });
  });

  it('treats a lease that expires later than one TTL from now as stale (security review L5)', async () => {
    await fakeBrowser.storage.local.set({
      [SYNC_LOCK_KEY]: { owner: 'planted', runId: 'run-x', expiresAt: NOW + 50 * SYNC_LOCK_TTL_MS },
    });

    expect(await fallbackLock().runExclusive(() => Promise.resolve('ran'))).toEqual({
      acquired: true,
      value: 'ran',
    });
  });

  it('renews its lease on a timer while a long step runs (review L7)', async () => {
    const clock = manualClock(NOW);
    const lock = fallbackLock({ clock, renewEveryMs: 5 });

    await lock.runExclusive(async () => {
      clock.advance(90_000);
      await vi.waitFor(async () => {
        expect(await storedLease()).toMatchObject({ expiresAt: NOW + 90_000 + SYNC_LOCK_TTL_MS });
      });
    });
  });

  it('keeps a lease under its own key, beside the lease of the corpus sync', async () => {
    const corpus = fallbackLock({ owner: 'corpus' });
    const bulk = fallbackLock({ key: 'bulk.lock', owner: 'bulk' });

    const outcome = await corpus.runExclusive(async () =>
      bulk.runExclusive(async () => ({
        corpus: await storedLease(),
        bulk: (await fakeBrowser.storage.local.get('bulk.lock'))['bulk.lock'],
      })),
    );

    expect(outcome).toMatchObject({
      acquired: true,
      value: { acquired: true, value: { corpus: { owner: 'corpus' }, bulk: { owner: 'bulk' } } },
    });
    expect(await fakeBrowser.storage.local.get(['bulk.lock', SYNC_LOCK_KEY])).toEqual({});
  });

  it('keeps the lease of a lock with its own key there, so two locks never meet (T7.23)', async () => {
    const writes = fallbackLock({ name: 'github-writes', key: 'throttle.lock' });
    await fakeBrowser.storage.local.set({
      [SYNC_LOCK_KEY]: { owner: 'sync', runId: 'lease-s', expiresAt: NOW + SYNC_LOCK_TTL_MS },
    });

    const outcome = await writes.runExclusive(async () => {
      const lease = (await fakeBrowser.storage.local.get('throttle.lock'))['throttle.lock'];
      return lease;
    });

    expect(outcome).toMatchObject({
      acquired: true,
      value: { expiresAt: NOW + SYNC_LOCK_TTL_MS },
    });
    expect(await storedLease()).toMatchObject({ owner: 'sync', runId: 'lease-s' });
    expect((await fakeBrowser.storage.local.get('throttle.lock'))['throttle.lock']).toBeUndefined();
  });

  it('falls back to the storage lease when the browser has no Web Locks', async () => {
    vi.stubGlobal('navigator', {});
    const lock = createSyncLock({
      storage: fakeBrowser.storage.local,
      clock: manualClock(NOW),
      settle: () => Promise.resolve(),
    });

    await lock.runExclusive(async () => {
      expect(await storedLease()).toMatchObject({ expiresAt: NOW + SYNC_LOCK_TTL_MS });
    });
  });
});
