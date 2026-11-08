import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { testClient } from '../../../tests/support/github-client';
import { createUserStores, type UserStores } from '@/features/dashboard-ui/user-stores';
import { WRITE_THROTTLE_KEY, createWriteThrottle } from '@/features/github-api/write-throttle';
import { getDb } from '@/shared/db/db';
import { manualClock } from '@/shared/time/clock';
import { starSavedRepo } from './star-repo';

// T3.25, T7.23: the star of a repository saved in the extension is a GitHub write like a bulk
// unstar or an owner import, so it takes a slot of the write bucket they all share and reports
// its answer to it. A click waits for a slot only a few seconds (10); a slot further away (a
// paused bucket, or the hourly cap reached by an import) fails at once, sends nothing and says
// when to try again.

const NOW = Date.parse('2026-11-04T09:00:00.000Z');
const PUT = `${TEST_API}/user/starred/example-org/saved-7`;
const REPO = { id: 7, fullName: 'example-org/saved-7' };

let stores: UserStores;
let puts = 0;
let waits: readonly number[] = [];

/** The bucket on a clock that only its own wait moves. */
function bucket() {
  const clock = manualClock(NOW);
  return createWriteThrottle({
    clock,
    wait: (ms) => {
      waits = [...waits, ms];
      clock.advance(ms);
      return Promise.resolve();
    },
  });
}

/** The write client of the stored token: it never retries a secondary limit in place. */
const write = () =>
  Promise.resolve(testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } }));

function answer(response: () => Response): void {
  server.use(
    http.put(PUT, () => {
      puts += 1;
      return response();
    }),
  );
}

async function bucketState(): Promise<unknown> {
  return (await fakeBrowser.storage.local.get(WRITE_THROTTLE_KEY))[WRITE_THROTTLE_KEY];
}

beforeEach(async () => {
  const db = getDb();
  await Promise.all([db.repos.clear(), db.savedRepos.clear()]);
  stores = createUserStores(db);
  await db.repos.put(
    storedRepo(7, {
      fullName: 'example-org/saved-7',
      ownerLogin: 'example-org',
      sources: { starred: false, owned: false },
      starredAt: null,
    }),
  );
  await stores.saved.save({ repoId: 7, nodeId: 'R_example_7', fullName: 'example-org/saved-7' });
  puts = 0;
  waits = [];
});

describe('starSavedRepo and the write bucket (T7.23)', () => {
  it('waits for a slot of the bucket every GitHub write shares, then stars', async () => {
    answer(() => new HttpResponse(null, { status: 204 }));
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants: [NOW], pausedUntil: null, strikes: 0 },
    });
    const deps = { stores, rest: write, throttle: bucket() };

    const result = await starSavedRepo(deps, REPO);

    expect(result).toEqual({ success: true, data: undefined });
    expect(waits).toEqual([1000]);
    expect(puts).toBe(1);
    expect(await bucketState()).toMatchObject({ grants: [NOW, NOW + 1000] });
    expect(await stores.saved.get(7)).toBeNull();
  });

  it('reports the answer to the bucket: a secondary limit pauses every writer', async () => {
    answer(() =>
      HttpResponse.json({ message: 'You have exceeded a secondary rate limit.' }, { status: 403 }),
    );
    const deps = { stores, rest: write, throttle: bucket() };

    const result = await starSavedRepo(deps, REPO);

    expect(result).toEqual({
      success: false,
      error: { messageKey: 'errors.saved.secondaryRateLimit' },
    });
    expect(puts).toBe(1);
    expect(await bucketState()).toMatchObject({ strikes: 1, pausedUntil: NOW + 60_000 });
    expect(await stores.saved.get(7)).not.toBeNull();
  });

  it('sends nothing when the next slot is further away than a click waits', async () => {
    answer(() => new HttpResponse(null, { status: 204 }));
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants: [], pausedUntil: NOW + 60_000, strikes: 1 },
    });
    const deps = { stores, rest: write, throttle: bucket() };

    const result = await starSavedRepo(deps, REPO);

    expect(result).toEqual({
      success: false,
      error: { messageKey: 'errors.saved.writesBusy', retryAt: NOW + 60_000 },
    });
    expect(puts).toBe(0);
    expect(waits).toEqual([]);
    expect(await stores.saved.get(7)).not.toBeNull();
  });

  it('takes no slot without a token', async () => {
    const deps = { stores, rest: () => Promise.resolve(null), throttle: bucket() };

    const result = await starSavedRepo(deps, REPO);

    expect(result).toEqual({ success: false, error: { messageKey: 'errors.saved.noToken' } });
    expect(await bucketState()).toBeUndefined();
  });
});
