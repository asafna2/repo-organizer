import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createSyncLock } from '@/features/corpus/sync-lock';
import { createLogger } from '@/shared/logger';
import { err, ok } from '@/shared/result';
import { manualClock, type ManualClock } from '@/shared/time/clock';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { testClient } from '../../../tests/support/github-client';
import { GitHubHttpError, GitHubRateLimitError, GitHubSecondaryRateLimitError } from './errors';
import { isRepoStarred, starRepo, unstarRepo } from './starred-api';
import {
  WRITE_LOCK_KEY,
  WRITE_THROTTLE_KEY,
  createWriteThrottle,
  getWriteThrottle,
  reportingWrites,
  type WriteThrottleOptions,
} from './write-throttle';

// T7.23, PRD 3.4, 3.8: the shared write bucket lives in storage.local (`throttle.writes`), so it
// survives a stopped service worker, and changes only under a lock across contexts, so two
// contexts (the worker's import, the dashboard's unstar) never take the same slot. A rate limit
// answer of one writer pauses them all.

const NOW = Date.parse('2026-11-03T10:00:00Z');
const quiet = createLogger({ dev: false });

/** One context's throttle on the shared fake storage.local; its waits move the clock. */
function context(clock: ManualClock = manualClock(NOW), extra: Partial<WriteThrottleOptions> = {}) {
  let waits: readonly number[] = [];
  const throttle = createWriteThrottle({
    storage: fakeBrowser.storage.local,
    clock,
    wait: (ms) => {
      waits = [...waits, ms];
      clock.advance(ms);
      return Promise.resolve();
    },
    logger: quiet,
    ...extra,
  });
  return { throttle, clock, waits: () => waits };
}

async function stored(): Promise<unknown> {
  return (await fakeBrowser.storage.local.get(WRITE_THROTTLE_KEY))[WRITE_THROTTLE_KEY];
}

/** A wait that lets other tasks run, so a context holding the lock can finish. */
const yieldWait = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 1);
  });

describe('the shared write bucket', () => {
  it('grants the first write at once, keeps it in storage.local and spaces the next', async () => {
    const { throttle } = context();

    expect(await throttle.acquire()).toEqual({ granted: true, at: NOW });
    expect(await stored()).toEqual({ v: 1, grants: [NOW], pausedUntil: null, strikes: 0 });
    expect(await throttle.acquire()).toEqual({ granted: false, retryAt: NOW + 1000 });
  });

  it('waits in place for the next slot, one write a second', async () => {
    const { throttle, waits } = context();

    const taken = [await throttle.take(), await throttle.take(), await throttle.take()];

    expect(taken).toEqual([
      { kind: 'granted', at: NOW },
      { kind: 'granted', at: NOW + 1000 },
      { kind: 'granted', at: NOW + 2000 },
    ]);
    expect(waits()).toEqual([1000, 1000]);
  });

  it('defers instead of waiting longer than maxWaitMs, and takes nothing', async () => {
    const { throttle, waits } = context();
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants: [], pausedUntil: NOW + 60_000, strikes: 1 },
    });

    expect(await throttle.take({ maxWaitMs: 10_000 })).toEqual({
      kind: 'deferred',
      retryAt: NOW + 60_000,
    });
    expect(await stored()).toMatchObject({ grants: [] });
    expect(waits()).toEqual([]);
  });

  // Code review M6: a page can say what a run waits for, and until when.
  it('tells before each wait in place when its slot is due and how long the wait is', async () => {
    const { throttle } = context();
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants: [], pausedUntil: NOW + 60_000, strikes: 1 },
    });
    const onWait = vi.fn();

    expect(await throttle.take({ onWait })).toEqual({ kind: 'granted', at: NOW + 60_000 });
    expect(await throttle.take({ onWait })).toEqual({ kind: 'granted', at: NOW + 61_000 });
    expect(onWait.mock.calls).toEqual([
      [NOW + 60_000, 60_000],
      [NOW + 61_000, 1000],
    ]);
  });

  // Code review L14: maxWaitMs bounds the whole wait, even when another writer takes each slot.
  it('defers once the waits together would pass maxWaitMs', async () => {
    const clock = manualClock(NOW);
    let competing = 3;
    const { throttle } = context(clock, {
      wait: async (ms) => {
        clock.advance(ms);
        if (competing > 0) {
          competing -= 1;
          const grants = [clock.now()];
          await fakeBrowser.storage.local.set({
            [WRITE_THROTTLE_KEY]: { v: 1, grants, pausedUntil: null, strikes: 0 },
          });
        }
      },
    });
    await throttle.take();

    expect(await throttle.take({ maxWaitMs: 1500 })).toEqual({
      kind: 'deferred',
      retryAt: NOW + 2000,
    });
  });

  it('stops waiting once the signal aborts', async () => {
    const controller = new AbortController();
    const { throttle } = context(manualClock(NOW), {
      wait: () => {
        controller.abort();
        return Promise.resolve();
      },
    });
    await throttle.take();

    expect(await throttle.take({ signal: controller.signal })).toEqual({ kind: 'aborted' });
    expect(await stored()).toMatchObject({ grants: [NOW] });
  });

  it('keeps its budget when the service worker stops and starts again', async () => {
    const before = context();
    await before.throttle.take();
    await before.throttle.take();

    const after = context(before.clock);

    expect(await after.throttle.acquire()).toEqual({ granted: false, retryAt: NOW + 2000 });
    expect(await after.throttle.nextSlotAt()).toBe(NOW + 2000);
  });

  it('never lets two contexts take the same slot (Web Locks)', async () => {
    const clock = manualClock(NOW);
    const first = context(clock, { wait: yieldWait }).throttle;
    const second = context(clock, { wait: yieldWait }).throttle;

    const results = await Promise.all(
      Array.from({ length: 5 }, () => [first.acquire(), second.acquire()]).flat(),
    );

    expect(results.filter((result) => result.granted)).toHaveLength(1);
    expect(await stored()).toMatchObject({ grants: [NOW] });
  });

  it('never lets two contexts take the same slot (storage lease, under its own key)', async () => {
    const clock = manualClock(NOW);
    const leaseLock = () =>
      createSyncLock({
        name: 'github-writes-test',
        key: WRITE_LOCK_KEY,
        locks: null,
        storage: fakeBrowser.storage.local,
        clock,
        settle: yieldWait,
      });
    const first = context(clock, { wait: yieldWait, lock: leaseLock() }).throttle;
    const second = context(clock, { wait: yieldWait, lock: leaseLock() }).throttle;

    const results = await Promise.all([first.acquire(), second.acquire(), first.acquire()]);

    expect(results.filter((result) => result.granted)).toHaveLength(1);
    expect((await fakeBrowser.storage.local.get('sync.lock'))['sync.lock']).toBeUndefined();
  });

  it('pauses every writer after a 403 secondary limit: retry-after, but a minute at least', async () => {
    server.use(
      http.put(`${TEST_API}/user/starred/:owner/:repo`, () =>
        HttpResponse.json(
          { message: 'You have exceeded a secondary rate limit.' },
          { status: 403, headers: { 'retry-after': '30' } },
        ),
      ),
    );
    const one = context();
    const other = context(one.clock);
    const client = testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } });

    await one.throttle.take();
    const result = await starRepo(client, 'example-org/repo-1');
    await one.throttle.report(result);

    expect(result.success ? null : result.error).toBeInstanceOf(GitHubSecondaryRateLimitError);
    expect(await other.throttle.acquire()).toEqual({ granted: false, retryAt: NOW + 60_000 });
    expect(await stored()).toMatchObject({ strikes: 1, pausedUntil: NOW + 60_000 });
  });

  it('pauses every writer until the reset after a primary limit; a success clears the strikes', async () => {
    const { throttle } = context();
    await throttle.report(err(new GitHubSecondaryRateLimitError(1000, 1)));
    await throttle.report(err(new GitHubRateLimitError(NOW + 600_000)));

    expect(await stored()).toMatchObject({ strikes: 1, pausedUntil: NOW + 600_000 });

    await throttle.report(ok(undefined));
    expect(await stored()).toMatchObject({ strikes: 0, pausedUntil: NOW + 600_000 });
  });

  it('changes nothing for an answer that is no rate limit', async () => {
    const { throttle } = context();

    await throttle.report(err(new GitHubHttpError(500)));
    await throttle.report(ok(undefined));

    expect(await stored()).toBeUndefined();
  });

  it('starts afresh from a damaged stored budget, with a warning', async () => {
    const logger = createLogger({ dev: false });
    const { throttle } = context(manualClock(NOW), { logger });
    await fakeBrowser.storage.local.set({ [WRITE_THROTTLE_KEY]: { v: 2, grants: 'x' } });

    expect(await throttle.acquire()).toEqual({ granted: true, at: NOW });
    expect(logger.entries()).toContainEqual(
      expect.objectContaining({
        level: 'warn',
        message: expect.stringContaining('damaged') as string,
        context: { key: WRITE_THROTTLE_KEY },
      }),
    );
  });

  // Security review L-6: a pause or grants stamped while the clock ran ahead would block every
  // write until the wall time caught up; the stored state is clamped to the clock and kept.
  it('clamps a pause far ahead of the clock to an hour, and keeps the clamp', async () => {
    const { throttle, clock } = context();
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants: [], pausedUntil: NOW + 10 * 3_600_000, strikes: 0 },
    });

    expect(await throttle.acquire()).toEqual({ granted: false, retryAt: NOW + 3_600_000 });
    expect(await stored()).toMatchObject({ pausedUntil: NOW + 3_600_000 });
    clock.advance(3_600_000);

    expect(await throttle.acquire()).toEqual({ granted: true, at: NOW + 3_600_000 });
  });

  it('counts grants stamped in the future as now, keeps them so, and lets them age out', async () => {
    const { throttle, clock } = context();
    const ahead = NOW + 2 * 3_600_000;
    const grants = Array.from({ length: 450 }, (_, index) => ahead + index);
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants, pausedUntil: null, strikes: 0 },
    });

    expect(await throttle.acquire()).toEqual({ granted: false, retryAt: NOW + 3_600_000 });
    expect((await stored()) as { grants: readonly number[] }).toMatchObject({
      grants: Array.from({ length: 450 }, () => NOW),
    });
    clock.advance(3_600_000);

    expect(await throttle.acquire()).toEqual({ granted: true, at: NOW + 3_600_000 });
  });

  it('estimates when the next writes will all have started', async () => {
    const { throttle } = context();

    expect(await throttle.nextSlotAt()).toBe(NOW);
    await throttle.take();
    expect(await throttle.nextSlotAt()).toBe(NOW + 1000);
    expect(await throttle.estimateDoneAt(3)).toBe(NOW + 3000);
  });

  it('estimates on its own clock how long until the next writes will all have started', async () => {
    const clock = manualClock(NOW);
    const { throttle } = context(clock);

    expect(await throttle.estimateWaitMs(0)).toBe(0);
    expect(await throttle.estimateWaitMs(3)).toBe(2000);
    // 450 writes an hour: the 451st waits for the first of the hour to leave the window.
    expect(await throttle.estimateWaitMs(451)).toBe(3_600_000);
    await throttle.take();
    clock.advance(400);
    expect(await throttle.estimateWaitMs(1)).toBe(600);
    expect(await throttle.estimateWaitMs(3)).toBe(2600);
  });

  it('waits on the real timer by default (vi fake timers)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(NOW);
      const throttle = createWriteThrottle({ storage: fakeBrowser.storage.local, logger: quiet });
      await throttle.take();
      let settled = false;
      const second = throttle.take().finally(() => {
        settled = true;
      });

      await vi.advanceTimersByTimeAsync(999);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await second).toEqual({ kind: 'granted', at: NOW + 1000 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports every PUT and DELETE answer of a client it wraps, never a GET', async () => {
    const limited = () =>
      HttpResponse.json(
        { message: 'You have exceeded a secondary rate limit.' },
        { status: 403, headers: { 'retry-after': '30' } },
      );
    server.use(
      http.get(`${TEST_API}/user/starred/:owner/:repo`, limited),
      http.delete(`${TEST_API}/user/starred/:owner/:repo`, limited),
    );
    const { throttle } = context();
    const client = reportingWrites(
      testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } }),
      throttle,
    );

    await isRepoStarred(client, 'example-org/repo-1');
    expect(await stored()).toBeUndefined();

    await unstarRepo(client, 'example-org/repo-1');
    expect(await stored()).toMatchObject({ strikes: 1, pausedUntil: NOW + 60_000 });
    expect(client.baseUrl).toBe(TEST_API);
  });

  it('ends a long wait for a slot as soon as the signal aborts (real timers)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(NOW);
      await fakeBrowser.storage.local.set({
        [WRITE_THROTTLE_KEY]: { v: 1, grants: [], pausedUntil: NOW + 600_000, strikes: 1 },
      });
      const throttle = createWriteThrottle({ storage: fakeBrowser.storage.local, logger: quiet });
      const controller = new AbortController();
      let outcome: unknown = null;
      const taking = throttle.take({ signal: controller.signal }).then((value) => {
        outcome = value;
      });

      await vi.advanceTimersByTimeAsync(1000);
      expect(outcome).toBeNull();
      controller.abort();
      await taking;

      expect(outcome).toEqual({ kind: 'aborted' });
      expect(await stored()).toMatchObject({ grants: [] });
    } finally {
      vi.useRealTimers();
    }
  });

  it('gives one bucket to every caller of a context', () => {
    expect(getWriteThrottle()).toBe(getWriteThrottle());
  });
});
