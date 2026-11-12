// Try-out 2026-11-12, code review M3, L4, L5 (D58): the popup's quick save runs in the background,
// which outlives the popup. It answers extension pages only, takes only a name the popup would
// offer, saves through save-by-name.ts, opens the dashboard itself (once) at the repository's
// details after a confirmed save, and answers a typed failure with its parameters otherwise.
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import { createSavedStore } from '@/features/saved/saved-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { SenderInfo } from '@/shared/messaging/protocol';
import { manualClock } from '@/shared/time/clock';
import { repoGraph, repoNodeJson } from '../../../tests/fixtures/repo-nodes';
import {
  GRAPHQL_URL,
  graphqlLog,
  repoGraphHandler,
} from '../../../tests/msw/handlers/github-graphql';
import { rateLimitHeaders } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testGraphQLClient } from '../../../tests/support/github-client';
import { RUNTIME_ID, appRouter, ask, githubSender, seedRepos } from '../../../tests/support/inject';
import { testStoreDeps } from '../../../tests/support/user-data';
import { QUICK_SAVE_LIMIT, createQuickSaveHandlers } from './quick-save-handlers';

const getDb = setupTestDb();
const SAVED_7 = 'example-org/saved-7';
const POPUP: SenderInfo = { id: RUNTIME_ID, url: fakeBrowser.runtime.getURL('/popup.html') };

interface Setup {
  readonly graphql?: () => Promise<GraphQLClient | null>;
  readonly clock?: ReturnType<typeof manualClock>;
}

function setup(db: RepoOrganizerDb, options: Setup = {}) {
  const { meta, newId } = testStoreDeps(db, 'quick');
  const open = vi.fn<(route: string) => Promise<void>>(() => Promise.resolve());
  const router = appRouter(
    createQuickSaveHandlers({
      db,
      storeDeps: { meta, newId },
      graphql: options.graphql ?? (() => Promise.resolve(testGraphQLClient())),
      openDashboard: open,
      clock: options.clock ?? manualClock(Date.parse('2026-11-12T10:00:00Z')),
    }),
  );
  const save = (fullName: string, sender: SenderInfo = POPUP) =>
    ask(router, sender, 'saved/quickSave', { fullName });
  return { open, save };
}

function failed(kind: 'token' | 'other', messageKey: string, rest: object = {}) {
  return { success: true, data: { status: 'failed', failure: { kind, messageKey, ...rest } } };
}

describe('saved/quickSave', () => {
  it('saves the repository, then opens its details in the dashboard', async () => {
    const db = getDb();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    const { open, save } = setup(db);

    expect(await save(SAVED_7)).toEqual({
      success: true,
      data: { status: 'saved', repoId: 7, fullName: SAVED_7 },
    });
    expect(open).toHaveBeenCalledExactlyOnceWith(`#/repo/${SAVED_7}?saved=new`);
    expect(await createSavedStore(db).get(7)).toMatchObject({ fullName: SAVED_7 });
    expect((await db.repos.get(7))?.status).toBe('active');
  });

  it('opens a repository the library has, marked as there already, without GitHub', async () => {
    const db = getDb();
    await seedRepos(db);
    const { open, save } = setup(db, { graphql: () => Promise.resolve(null) });

    expect(await save('Example-Org/Toolkit')).toEqual({
      success: true,
      data: { status: 'exists', repoId: 10, fullName: 'example-org/toolkit' },
    });
    expect(open).toHaveBeenCalledExactlyOnceWith('#/repo/example-org/toolkit?saved=exists');
  });

  it('answers the pages of the extension only, never a github.com page', async () => {
    const { open, save } = setup(getDb());

    expect(await save(SAVED_7, githubSender(`/${SAVED_7}`))).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
    expect(open).not.toHaveBeenCalled();
  });

  it.each(['settings/profile', 'orgs/example-org', 'example-org/atlas.git', 'example-org/..'])(
    'refuses %s, a name the popup never offers, without asking GitHub',
    async (fullName) => {
      const log = graphqlLog();
      server.use(repoGraphHandler(repoGraph([]), log.onRequest));
      const { open, save } = setup(getDb());

      expect(await save(fullName)).toEqual(failed('other', 'errors.saved.notRepoName'));
      expect(log.bodies()).toEqual([]);
      expect(open).not.toHaveBeenCalled();
    },
  );

  it('says that a token is missing, so the popup can point to the token settings', async () => {
    const { open, save } = setup(getDb(), { graphql: () => Promise.resolve(null) });

    expect(await save(SAVED_7)).toEqual(failed('token', 'errors.saved.noToken'));
    expect(open).not.toHaveBeenCalled();
  });

  it('says when GitHub has no such repository, with its name', async () => {
    server.use(repoGraphHandler(repoGraph([])));
    const { open, save } = setup(getDb());

    expect(await save('example-org/nothing')).toEqual(
      failed('other', 'errors.saved.notFound', { params: { name: 'example-org/nothing' } }),
    );
    expect(open).not.toHaveBeenCalled();
  });

  it('says when the request limit was reached, with when to try again', async () => {
    server.use(
      http.post(GRAPHQL_URL, () =>
        HttpResponse.json(
          { message: 'API rate limit exceeded' },
          { status: 403, headers: rateLimitHeaders(0, 1_900_000_000) },
        ),
      ),
    );
    const { save } = setup(getDb());

    expect(await save(SAVED_7)).toEqual(
      failed('other', 'errors.saved.rateLimit', { retryAt: expect.any(Number) as number }),
    );
  });

  it('says when GitHub cannot be reached', async () => {
    server.use(http.post(GRAPHQL_URL, () => HttpResponse.error()));
    const { save } = setup(getDb());

    expect(await save(SAVED_7)).toEqual(failed('other', 'errors.saved.network'));
  });

  // Review L4: the details open on a row only, so a save without one says so and opens nothing.
  it('opens nothing after a save whose row was not written, and says so', async () => {
    const db = getDb();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)])));
    vi.spyOn(db.repos, 'bulkPut').mockRejectedValue(new Error('quota'));
    const { open, save } = setup(db);

    expect(await save(SAVED_7)).toEqual(failed('other', 'saved.add.notListed'));
    expect(open).not.toHaveBeenCalled();
    expect(await createSavedStore(db).get(7)).not.toBeNull();
  });

  // Review L5: an unexpected error is a storage failure, never a silent one.
  it('answers a storage failure when the save throws', async () => {
    const { open, save } = setup(getDb(), { graphql: () => Promise.reject(new Error('closed')) });

    expect(await save(SAVED_7)).toEqual(failed('other', 'errors.userData.storage'));
    expect(open).not.toHaveBeenCalled();
  });

  it('saves and opens once when the same save is asked twice at once', async () => {
    const log = graphqlLog();
    server.use(repoGraphHandler(repoGraph([repoNodeJson(7)]), log.onRequest));
    const { open, save } = setup(getDb());

    const answers = await Promise.all([save(SAVED_7), save('Example-Org/Saved-7')]);

    expect(answers.map((answer) => (answer as { success: boolean }).success)).toEqual([true, true]);
    expect(open).toHaveBeenCalledOnce();
    expect(log.bodies()).toHaveLength(1);
  });

  it('takes a few saves a minute, then asks to wait', async () => {
    const db = getDb();
    await seedRepos(db);
    const clock = manualClock(Date.parse('2026-11-12T10:00:00Z'));
    const { save } = setup(db, { clock });
    for (let step = 0; step < QUICK_SAVE_LIMIT.max; step += 1) {
      expect(await save('example-org/toolkit')).toMatchObject({ data: { status: 'exists' } });
    }

    expect(await save('example-org/toolkit')).toEqual(failed('other', 'errors.saved.tooFast'));

    clock.advance(QUICK_SAVE_LIMIT.windowMs);
    expect(await save('example-org/toolkit')).toMatchObject({ data: { status: 'exists' } });
  });
});
