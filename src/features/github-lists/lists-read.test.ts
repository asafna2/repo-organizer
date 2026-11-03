import { describe, expect, it } from 'vitest';
import {
  graphqlHandler,
  graphqlJson,
  graphqlLog,
  type GraphQLBody,
} from '../../../tests/msw/handlers/github-graphql';
import {
  fakeItems,
  listsDeniedHandler,
  listsGraphHandler,
} from '../../../tests/msw/handlers/github-lists';
import { TEST_API } from '../../../tests/msw/handlers/github-rest';
import { server } from '../../../tests/msw/server';
import { TEST_TOKEN } from '../../../tests/support/github-client';
import {
  GitHubGraphQLError,
  GitHubHttpError,
  GitHubValidationError,
} from '@/features/github-api/errors';
import { createGraphQLClient } from '@/features/github-api/graphql-client';
import { fixedClock } from '@/shared/time/clock';
import type { Result } from '@/shared/result';
import { MAX_LIST_PAGES, readViewerLists, type ListsRead, type ListsReadError } from './lists-read';

const client = () =>
  createGraphQLClient({
    token: TEST_TOKEN,
    baseUrl: TEST_API,
    clock: fixedClock(Date.UTC(2026, 10, 3)),
  });

function read(result: Result<ListsRead, ListsReadError>): ListsRead {
  if (!result.success) {
    throw new Error(`expected lists, got ${result.error.code}`);
  }
  return result.data;
}

function failed(result: Result<ListsRead, ListsReadError>): ListsReadError {
  if (result.success) {
    throw new Error('expected a failure');
  }
  return result.error;
}

const onlyQueries = (bodies: readonly GraphQLBody[]) =>
  bodies.every(
    (body) => body.query.trimStart().startsWith('query ') && !/mutation/iu.test(body.query),
  );

describe('lists-read: reading every list and item (T4.10)', () => {
  it('pages past 100 items of a list and past a page of lists, with queries only', async () => {
    const log = graphqlLog();
    const lists = [
      { id: 'UL_1', name: 'Reading', items: fakeItems(230) },
      { id: 'UL_2', name: 'Tools', description: 'CLI', isPrivate: false, items: fakeItems(2, 500) },
      { id: 'UL_3', name: 'Empty', items: [] },
    ];
    server.use(listsGraphHandler(lists, { listsPerPage: 2, onRequest: log.onRequest }));

    const result = read(await readViewerLists(client()));

    expect(result.lists.map((list) => [list.id, list.items.length])).toEqual([
      ['UL_1', 230],
      ['UL_2', 2],
      ['UL_3', 0],
    ]);
    expect(result.lists[1]).toMatchObject({ name: 'Tools', description: 'CLI', isPrivate: false });
    expect(result.lists[0]?.items.at(-1)).toEqual({
      nodeId: 'R_example_230',
      repoId: 230,
      fullName: 'example-org/repo-230',
    });
    expect(result.requests).toBe(4);
    expect(result.cost).toBe(4);
    expect(onlyQueries(log.bodies())).toBe(true);
    expect(log.bodies().map((body) => body.variables)).toEqual([
      { after: null },
      { id: 'UL_1', after: '100' },
      { id: 'UL_1', after: '200' },
      { after: '2' },
    ]);
  });

  it('keeps repositories only, and a repository without a REST id has none', async () => {
    const items = [
      { nodeId: 'R_x', repoId: null, fullName: 'example-org/no-id' },
      { nodeId: 'X_1', repoId: null, fullName: '', typename: 'Gist' },
      ...fakeItems(1, 7),
    ];
    server.use(listsGraphHandler([{ id: 'UL_1', name: 'Mixed', items }]));

    const result = read(await readViewerLists(client()));

    expect(result.lists[0]?.items).toEqual([
      { nodeId: 'R_x', repoId: null, fullName: 'example-org/no-id' },
      { nodeId: 'R_example_7', repoId: 7, fullName: 'example-org/repo-7' },
    ]);
  });
});

describe('lists-read: a token that cannot read Lists (Gate G1 interim default)', () => {
  it.each(['INSUFFICIENT_SCOPES', 'FORBIDDEN'])('answers no-access for %s errors', async (type) => {
    server.use(listsDeniedHandler(type));

    expect(failed(await readViewerLists(client()))).toEqual({
      code: 'no-access',
      messageKey: 'errors.lists.noAccess',
    });
  });

  it('answers no-access for HTTP 403 and for lists that come back null with an access error', async () => {
    server.use(graphqlHandler(() => graphqlJson({ message: 'Resource not accessible' }, 403)));
    expect(failed(await readViewerLists(client()))).toMatchObject({ code: 'no-access' });

    server.use(
      graphqlHandler(() =>
        graphqlJson({
          data: { rateLimit: null, viewer: { lists: null } },
          errors: [{ type: 'FORBIDDEN', path: ['viewer', 'lists'] }],
        }),
      ),
    );
    expect(failed(await readViewerLists(client()))).toMatchObject({ code: 'no-access' });
  });
});

describe('lists-read: failures', () => {
  it('passes other errors on, so the import changes nothing', async () => {
    server.use(graphqlHandler(() => graphqlJson({ message: 'boom' }, 500)));
    expect(failed(await readViewerLists(client()))).toBeInstanceOf(GitHubHttpError);

    server.use(
      graphqlHandler(() =>
        graphqlJson({
          data: {
            rateLimit: null,
            viewer: { lists: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } },
          },
          errors: [{ type: 'SERVICE_UNAVAILABLE', path: ['viewer'] }],
        }),
      ),
    );
    expect(failed(await readViewerLists(client()))).toBeInstanceOf(GitHubGraphQLError);
  });

  it('refuses an answer of the wrong shape, lists that are null without an error, and a cursor that does not move', async () => {
    server.use(graphqlHandler(() => graphqlJson({ data: { viewer: { lists: 'none' } } })));
    expect(failed(await readViewerLists(client()))).toBeInstanceOf(GitHubValidationError);

    server.use(
      graphqlHandler(() => graphqlJson({ data: { rateLimit: null, viewer: { lists: null } } })),
    );
    expect(failed(await readViewerLists(client()))).toBeInstanceOf(GitHubValidationError);

    const stuck = { hasNextPage: true, endCursor: 'same' };
    server.use(
      graphqlHandler(() =>
        graphqlJson({
          data: { rateLimit: null, viewer: { lists: { pageInfo: stuck, nodes: [] } } },
        }),
      ),
    );
    expect(failed(await readViewerLists(client()))).toBeInstanceOf(GitHubValidationError);
  });

  it('gives up past the page limit of lists or of the items of one list', async () => {
    const many = Array.from({ length: MAX_LIST_PAGES + 1 }, (_, index) => ({
      id: `UL_${String(index)}`,
      name: `List ${String(index)}`,
      items: [],
    }));
    server.use(listsGraphHandler(many, { listsPerPage: 1 }));
    expect(failed(await readViewerLists(client()))).toBeInstanceOf(GitHubValidationError);

    const long = [{ id: 'UL_1', name: 'Long', items: fakeItems(MAX_LIST_PAGES + 1) }];
    server.use(listsGraphHandler(long, { itemsPerPage: 1 }));
    expect(failed(await readViewerLists(client()))).toBeInstanceOf(GitHubValidationError);
  });

  it('refuses the next item page of a list that is gone', async () => {
    const big = [{ id: 'UL_1', name: 'Big', items: fakeItems(150) }];
    server.use(listsGraphHandler(big, { vanishing: ['UL_1'] }));

    expect(failed(await readViewerLists(client()))).toBeInstanceOf(GitHubValidationError);
  });
});
