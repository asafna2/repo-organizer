// T7.23 (FR-19, PRD 3.5, 3.8, R28): the stars of an import go to GitHub one at a time, each in a
// slot of the write bucket every GitHub write shares; each success writes its row, membership
// and done item at once. A secondary limit (403) pauses every writer and leaves the repository
// pending; a slot further away than a short wait defers the run to the `import:resume` alarm; a
// revoked token or a missing permission fails what is left, so the batch can be undone.
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { WRITE_THROTTLE_KEY } from '@/features/github-api/write-throttle';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testClient } from '../../../tests/support/github-client';
import {
  listedOf,
  quiet,
  serveOwner,
  setupImportHarness,
} from '../../../tests/support/owner-import';
import { createImportBatchStore } from './import-batch-store';
import type { ImportChoice } from './import-plan';
import { RETRY_SOON_MS, runBatchStars, type ImportRunDeps } from './import-runner';

const testDb = setupTestDb();
const harness = setupImportHarness(testDb);

function store() {
  return createImportBatchStore(testDb(), harness.deps());
}

function runDeps(overrides: Partial<ImportRunDeps> = {}): ImportRunDeps {
  return {
    store: store(),
    client: () => Promise.resolve(testClient({ secondaryRetry: { maxRetries: 0, maxWaitMs: 0 } })),
    canWriteStars: () => Promise.resolve(true),
    throttle: harness.throttle(),
    clock: harness.deps().clock,
    logger: quiet,
    ...overrides,
  };
}

function stars(...ids: readonly number[]): readonly ImportChoice[] {
  return ids.map((id) => ({ id, action: 'star', target: { kind: 'owner-folder' } }));
}

async function statuses(batchId: string): Promise<readonly string[]> {
  return ((await store().get(batchId))?.items ?? []).map((item) => item.status);
}

describe('runBatchStars', () => {
  it('stars the pending repositories one a second, writing each success at once', async () => {
    harness.starEndpoint();
    const batch = await harness.confirm(stars(1, 2, 3));

    expect(await runBatchStars(runDeps(), batch, listedOf(1, 2, 3))).toEqual({ status: 'done' });

    expect(harness.requests().map((request) => `${request.method} ${request.name}`)).toEqual([
      'PUT example-org/repo-1',
      'PUT example-org/repo-2',
      'PUT example-org/repo-3',
    ]);
    expect(harness.waits()).toEqual([1000, 1000]);
    expect(await statuses(batch.id)).toEqual(['done', 'done', 'done']);
    expect(await testDb().repos.get(3)).toMatchObject({ sources: { starred: true } });
    expect((await testDb().folderItems.toArray()).map((item) => item.repoId)).toEqual([1, 2, 3]);
  });

  it('lists the owner again when it lost the names, and fails one the owner no longer lists', async () => {
    const owner = serveOwner('example-org', 'Organization', 2);
    harness.starEndpoint();
    const batch = await harness.confirm(stars(1, 2, 3));

    expect(await runBatchStars(runDeps(), batch)).toEqual({ status: 'done' });

    expect(owner.lists()).toHaveLength(1);
    expect(await statuses(batch.id)).toEqual(['done', 'done', 'failed']);
  });

  it('reports a repository GitHub refused as failed and goes on (partial failure)', async () => {
    harness.starEndpoint({ 'PUT example-org/repo-2': 422 });
    const batch = await harness.confirm(stars(1, 2, 3));

    expect(await runBatchStars(runDeps(), batch, listedOf(1, 2, 3))).toEqual({ status: 'done' });

    expect(await statuses(batch.id)).toEqual(['done', 'failed', 'done']);
    expect(await testDb().repos.get(2)).toBeUndefined();
  });

  it('waits after a 403 secondary limit: the repository stays pending, every writer pauses', async () => {
    const limited = {
      status: 403,
      message: 'You have exceeded a secondary rate limit.',
      headers: { 'retry-after': '30' },
    };
    harness.starEndpoint({ 'PUT example-org/repo-2': limited });
    const batch = await harness.confirm(stars(1, 2, 3));
    const now = harness.deps().clock.now();

    expect(await runBatchStars(runDeps(), batch, listedOf(1, 2, 3))).toEqual({
      status: 'waiting',
      retryAt: now + 1000 + 60_000,
    });
    expect(await statuses(batch.id)).toEqual(['done', 'pending', 'pending']);

    harness.starEndpoint();
    harness.deps().clock.advance(60_000);
    const resumed = (await store().get(batch.id)) ?? batch;
    expect(await runBatchStars(runDeps(), resumed, listedOf(1, 2, 3))).toEqual({
      status: 'done',
    });
    expect(harness.requests().map((request) => request.name)).toEqual([
      'example-org/repo-1',
      'example-org/repo-2',
      'example-org/repo-2',
      'example-org/repo-3',
    ]);
  });

  it('defers without a request when the hourly budget is used up', async () => {
    harness.starEndpoint();
    const batch = await harness.confirm(stars(1));
    const now = harness.deps().clock.now();
    const grants = Array.from({ length: 450 }, (_, index) => now - 450_000 + index * 1000);
    await fakeBrowser.storage.local.set({
      [WRITE_THROTTLE_KEY]: { v: 1, grants, pausedUntil: null, strikes: 0 },
    });

    expect(await runBatchStars(runDeps(), batch, listedOf(1))).toEqual({
      status: 'waiting',
      retryAt: now - 450_000 + 3_600_000,
    });
    expect(harness.requests()).toEqual([]);
  });

  it.each([
    [401, 'errors.github.auth'],
    [403, 'errors.ownerImport.noStarPermission'],
  ])('stops at %i and fails what is left, so the batch can be undone', async (status, key) => {
    harness.starEndpoint({ 'PUT example-org/repo-2': status });
    const batch = await harness.confirm(stars(1, 2, 3));

    expect(await runBatchStars(runDeps(), batch, listedOf(1, 2, 3))).toEqual({
      status: 'stopped',
      messageKey: key,
    });
    expect(await statuses(batch.id)).toEqual(['done', 'failed', 'failed']);
  });

  it('fails the stars before any request without Starring write or a token', async () => {
    harness.starEndpoint();
    const first = await harness.confirm(stars(1));
    const second = await harness.confirm(stars(2));

    expect(
      await runBatchStars(runDeps({ canWriteStars: () => Promise.resolve(false) }), first),
    ).toEqual({ status: 'stopped', messageKey: 'errors.ownerImport.noStarPermission' });
    expect(await runBatchStars(runDeps({ client: () => Promise.resolve(null) }), second)).toEqual({
      status: 'stopped',
      messageKey: 'errors.sync.noToken',
    });
    expect(harness.requests()).toEqual([]);
    expect([...(await statuses(first.id)), ...(await statuses(second.id))]).toEqual([
      'failed',
      'failed',
    ]);
  });

  it('keeps the stars pending after a network failure, for the next alarm', async () => {
    server.use(http.put(`${TEST_API}/user/starred/:owner/:repo`, () => HttpResponse.error()));
    const batch = await harness.confirm(stars(1));
    const now = harness.deps().clock.now();

    expect(await runBatchStars(runDeps(), batch, listedOf(1))).toEqual({
      status: 'waiting',
      retryAt: now + RETRY_SOON_MS,
    });
    expect(await statuses(batch.id)).toEqual(['pending']);
  });
});
