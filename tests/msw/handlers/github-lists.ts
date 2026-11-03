import type { HttpHandler, JsonBodyType } from 'msw';
import { graphqlHandler, graphqlJson, type GraphQLBody } from './github-graphql';

// A synthetic GitHub Lists endpoint for the read import (T4.10): `viewer.lists` with its first
// page of items, and `node(id:)` for the next item pages. Cursors are offsets as strings. Only
// queries are answered; nothing here reaches api.github.com.

export interface FakeListItem {
  readonly nodeId: string;
  readonly repoId: number | null;
  readonly fullName: string;
  /** Another item type than Repository, which the import skips. */
  readonly typename?: string;
}

export interface FakeList {
  readonly id: string;
  readonly name: string;
  readonly description?: string | null;
  readonly isPrivate?: boolean;
  readonly items: readonly FakeListItem[];
}

export interface ListsGraphOptions {
  readonly listsPerPage?: number;
  readonly itemsPerPage?: number;
  /** Lists deleted after the first page: their next item pages answer `node: null`. */
  readonly vanishing?: readonly string[];
  readonly onRequest?: (body: GraphQLBody) => void;
}

const RATE_LIMIT = { cost: 1, remaining: 4999, resetAt: '2026-11-03T11:00:00Z' };

/** `count` repository items with ids from `firstId` up. */
export function fakeItems(count: number, firstId = 1): readonly FakeListItem[] {
  return Array.from({ length: count }, (_, index) => {
    const id = firstId + index;
    return {
      nodeId: `R_example_${String(id)}`,
      repoId: id,
      fullName: `example-org/repo-${String(id)}`,
    };
  });
}

function itemNode(item: FakeListItem): JsonBodyType {
  return item.typename === undefined
    ? {
        __typename: 'Repository',
        id: item.nodeId,
        databaseId: item.repoId,
        nameWithOwner: item.fullName,
      }
    : { __typename: item.typename };
}

function pageOf<T>(all: readonly T[], after: unknown, size: number) {
  const start = typeof after === 'string' ? Number(after) : 0;
  const nodes = all.slice(start, start + size);
  const end = start + nodes.length;
  return { nodes, pageInfo: { hasNextPage: end < all.length, endCursor: String(end) } };
}

/** Answers both Lists queries from `lists`, in pages of the given sizes. */
export function listsGraphHandler(
  lists: readonly FakeList[],
  options: ListsGraphOptions = {},
): HttpHandler {
  const itemsOf = (list: FakeList, after: unknown) => {
    const page = pageOf(list.items, after, options.itemsPerPage ?? 100);
    return { pageInfo: page.pageInfo, nodes: page.nodes.map(itemNode) };
  };
  return graphqlHandler((body) => {
    if (body.query.includes('query ListItems')) {
      const gone = options.vanishing ?? [];
      const list = lists.find((each) => each.id === body.variables.id && !gone.includes(each.id));
      const node =
        list === undefined
          ? null
          : { __typename: 'UserList', items: itemsOf(list, body.variables.after) };
      return graphqlJson({ data: { rateLimit: RATE_LIMIT, node } });
    }
    const page = pageOf(lists, body.variables.after, options.listsPerPage ?? 100);
    const nodes = page.nodes.map((list) => ({
      id: list.id,
      name: list.name,
      description: list.description ?? null,
      isPrivate: list.isPrivate ?? true,
      items: itemsOf(list, null),
    }));
    return graphqlJson({
      data: { rateLimit: RATE_LIMIT, viewer: { lists: { pageInfo: page.pageInfo, nodes } } },
    });
  }, options.onRequest);
}

/** GitHub's answer to a token that may not read Lists: errors of `type` and no data. */
export function listsDeniedHandler(type = 'INSUFFICIENT_SCOPES'): HttpHandler {
  return graphqlHandler(() =>
    graphqlJson({ data: null, errors: [{ type, path: ['viewer', 'lists'], message: 'denied' }] }),
  );
}
