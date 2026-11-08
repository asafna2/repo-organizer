import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  graphqlJson,
  graphqlHandler,
  graphqlLog,
} from '../../../tests/msw/handlers/github-graphql';
import {
  fakeItems,
  listsDeniedHandler,
  listsGraphHandler,
  type FakeList,
} from '../../../tests/msw/handlers/github-lists';
import { server } from '../../../tests/msw/server';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testGraphQLClient } from '../../../tests/support/github-client';
import { TEST_DEVICE, testStoreDeps } from '../../../tests/support/user-data';
import { createTokenStore } from '@/features/auth/token-store';
import { parseToken } from '@/features/auth/token-schema';
import { createLogger } from '@/shared/logger';
import type { SenderInfo } from '@/shared/messaging/protocol';
import { createMessageRouter } from '@/shared/messaging/router';
import { createListsHandlers, storedListsClient, type ListsHandlerDeps } from './lists-handlers';

// T4.10: the dashboard asks the background to import the viewer's GitHub Lists once, read only.
// The background builds the GraphQL client from the stored token (corpus/sync-clients.ts, review
// M1). Gate G1 is undecided, so a token that cannot read Lists answers the documented skip,
// never an error; without a stored token nothing is requested.
const testDb = setupTestDb();
const DASHBOARD: SenderInfo = {
  id: fakeBrowser.runtime.id,
  url: fakeBrowser.runtime.getURL('/dashboard.html'),
};
const LISTS: readonly FakeList[] = [{ id: 'UL_1', name: 'Reading', items: fakeItems(2, 101) }];

function listsRouter(overrides: Partial<ListsHandlerDeps> = {}) {
  const store = testStoreDeps(testDb(), 'lists');
  const logger = createLogger({ dev: false });
  const handlers = createListsHandlers({
    db: testDb(),
    getClient: () => Promise.resolve(testGraphQLClient({ clock: store.clock })),
    importDeps: { clock: store.clock, meta: store.meta, newId: store.newId, logger },
    ...overrides,
  });
  return createMessageRouter({ handlers, logger });
}

function importNow(overrides: Partial<ListsHandlerDeps> = {}, payload: unknown = {}) {
  return listsRouter(overrides).handle({ type: 'lists/import', payload }, DASHBOARD);
}

describe('lists/import (T4.10)', () => {
  it('imports the Lists as folders with queries only, and answers the counts', async () => {
    const log = graphqlLog();
    server.use(listsGraphHandler(LISTS, { onRequest: log.onRequest }));

    expect(await importNow()).toEqual({
      success: true,
      data: {
        status: 'imported',
        lists: 1,
        foldersCreated: 1,
        foldersReused: 0,
        itemsAdded: 2,
        itemsSkipped: 0,
        requests: 1,
      },
    });
    const [folder] = await testDb().folders.toArray();
    expect(folder).toMatchObject({ name: 'Reading', parentId: null, deviceId: TEST_DEVICE });
    expect(await testDb().folderItems.count()).toBe(2);
    expect(log.bodies().every((body) => !/mutation/iu.test(body.query))).toBe(true);
  });

  // Phase 4 review L10: a read with no lists answers zero lists through the message schema, and
  // the snapshot of the last import stays.
  it('answers zero lists for a read that finds none, keeping the last snapshot', async () => {
    server.use(listsGraphHandler(LISTS));
    await importNow();
    server.use(listsGraphHandler([]));

    expect(await importNow()).toMatchObject({
      success: true,
      data: { status: 'imported', lists: 0, foldersCreated: 0, itemsAdded: 0 },
    });
    expect(await testDb().listsSnapshot.count()).toBe(1);
  });

  it('answers the documented skip, not an error, for a token that cannot read Lists', async () => {
    server.use(listsDeniedHandler());

    expect(await importNow()).toEqual({
      success: true,
      data: { status: 'skipped', reason: 'no-access', messageKey: 'errors.lists.noAccess' },
    });
    expect(await testDb().folders.count()).toBe(0);
    expect(await testDb().listsSnapshot.count()).toBe(0);
  });

  it('answers the error of a read that failed otherwise, and writes nothing', async () => {
    server.use(graphqlHandler(() => graphqlJson({ message: 'Server Error' }, 502)));

    const response = await importNow();

    expect(response).toMatchObject({ success: false });
    expect(response.success ? null : response.error).toMatch(/^errors\.github\./u);
    expect(await testDb().folders.count()).toBe(0);
  });

  it('asks for a token first when none is stored, and sends no request', async () => {
    const log = graphqlLog();
    server.use(listsGraphHandler(LISTS, { onRequest: log.onRequest }));

    // The default client: built from storage.local, where no token is stored.
    const store = testStoreDeps(testDb(), 'lists');
    const handlers = createListsHandlers({ db: testDb(), importDeps: { meta: store.meta } });
    const router = createMessageRouter({ handlers, logger: createLogger({ dev: false }) });
    const response = await router.handle({ type: 'lists/import', payload: {} }, DASHBOARD);

    expect(response).toEqual({ success: false, error: 'errors.sync.noToken' });
    expect(log.bodies()).toEqual([]);
    expect(await testDb().folders.count()).toBe(0);
  });

  it('refuses a payload with fields', async () => {
    expect(await importNow({}, { token: 'x' })).toMatchObject({ success: false });
  });
});

describe('storedListsClient', () => {
  it('builds no client while no token is stored', async () => {
    expect(await storedListsClient()).toBeNull();
  });

  it('builds a GraphQL client from the stored token once one is stored', async () => {
    const token = parseToken('fake_token_for_tests_0003');
    if (!token.success) {
      throw new Error('The test token is invalid.');
    }
    await createTokenStore().saveToken(token.data);

    const client = await storedListsClient();

    expect(client?.endpoint).toMatch(/^https?:\/\/.+\/graphql$/u);
  });
});
