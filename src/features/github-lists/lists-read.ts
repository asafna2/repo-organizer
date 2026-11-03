// A fresh read of the viewer's GitHub Lists and all of their items (T4.10; PRD 3.8 step 1, GNF
// Q2): pages of lists, and for each list the pages of its items past the first 100, one request
// after the other. Nothing is written here and no mutation is ever sent. Gate G1 has not been
// decided (spike S1 has not run), so its interim default holds: whether a token can read Lists is
// not known in advance. An answer that refuses access (errors of type FORBIDDEN or
// INSUFFICIENT_SCOPES, or HTTP 403) is `no-access`, and the import is skipped until the user
// gives a token that can (a classic token with the `user` scope). Any other error fails the whole
// read, as does a cursor that does not move or a page count past MAX_LIST_PAGES.
import {
  GitHubGraphQLError,
  GitHubHttpError,
  GitHubValidationError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { GraphQLClient, GraphQLErrorItem } from '@/features/github-api/graphql-client';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import {
  LIST_ITEMS_QUERY,
  VIEWER_LISTS_QUERY,
  listItemsSchema,
  viewerListsSchema,
  type ListItemNode,
  type ListNode,
  type PageInfo,
} from './lists-graphql';

/** At most this many pages per connection, as a guard against a cursor that never ends. */
export const MAX_LIST_PAGES = 50;

export interface ListRead {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly isPrivate: boolean;
  readonly items: readonly ListItemNode[];
}

export interface ListsRead {
  readonly lists: readonly ListRead[];
  readonly requests: number;
  /** The sum of `rateLimit.cost`; null when GitHub reported none. */
  readonly cost: number | null;
}

export type ListsReadError =
  { readonly code: 'no-access'; readonly messageKey: MessageKey } | GitHubApiError;

const ACCESS_TYPES: ReadonlySet<string> = new Set(['FORBIDDEN', 'INSUFFICIENT_SCOPES']);
const NO_ACCESS: ListsReadError = { code: 'no-access', messageKey: 'errors.lists.noAccess' };

interface Tally {
  readonly requests: number;
  readonly cost: number | null;
}

type ListsPage = Readonly<{ pageInfo: PageInfo; nodes: readonly ListNode[] }>;

function typesOf(errors: readonly GraphQLErrorItem[]): readonly string[] {
  return [...new Set(errors.map((error) => error.type ?? 'UNKNOWN'))];
}

function onlyAccessErrors(types: readonly string[]): boolean {
  return types.length > 0 && types.every((type) => ACCESS_TYPES.has(type));
}

function denied(error: GitHubApiError): boolean {
  return error instanceof GitHubHttpError
    ? error.status === 403
    : error instanceof GitHubGraphQLError && onlyAccessErrors(error.types);
}

function counted(tally: Tally, cost: number | null): Tally {
  return {
    requests: tally.requests + 1,
    cost: cost === null ? tally.cost : (tally.cost ?? 0) + cost,
  };
}

/** The cursor of the next page (null: none), or an error for a cursor that does not move. */
function nextCursor(
  page: PageInfo,
  seen: ReadonlySet<string>,
): Result<string | null, GitHubApiError> {
  if (!page.hasNextPage) {
    return ok(null);
  }
  return page.endCursor === null || seen.has(page.endCursor)
    ? err(new GitHubValidationError(['pageInfo.endCursor']))
    : ok(page.endCursor);
}

async function listsPage(
  client: GraphQLClient,
  after: string | null,
): Promise<Result<{ readonly cost: number | null; readonly lists: ListsPage }, ListsReadError>> {
  const answer = await client.query(VIEWER_LISTS_QUERY, { after }, viewerListsSchema);
  if (!answer.success) {
    return err(denied(answer.error) ? NO_ACCESS : answer.error);
  }
  const types = typesOf(answer.data.errors);
  const { cost, lists } = answer.data.data;
  if (lists === null) {
    if (types.length === 0) {
      return err(new GitHubValidationError(['viewer.lists']));
    }
    return err(onlyAccessErrors(types) ? NO_ACCESS : new GitHubGraphQLError(types));
  }
  return types.length > 0 ? err(new GitHubGraphQLError(types)) : ok({ cost, lists });
}

/** The items of `list` past its first page, with the requests they took. */
async function allItems(
  client: GraphQLClient,
  list: ListNode,
  start: Tally,
): Promise<
  Result<{ readonly items: readonly ListItemNode[]; readonly tally: Tally }, ListsReadError>
> {
  let items = list.items.items;
  let tally = start;
  let seen: ReadonlySet<string> = new Set();
  let cursor = nextCursor(list.items.pageInfo, seen);
  for (let page = 1; cursor.success && cursor.data !== null; page += 1) {
    if (page >= MAX_LIST_PAGES) {
      return err(new GitHubValidationError(['items.pageInfo']));
    }
    seen = new Set([...seen, cursor.data]);
    const answer = await client.query(
      LIST_ITEMS_QUERY,
      { id: list.id, after: cursor.data },
      listItemsSchema,
    );
    if (!answer.success) {
      return err(denied(answer.error) ? NO_ACCESS : answer.error);
    }
    const next = answer.data.data.items;
    if (answer.data.errors.length > 0 || next === null) {
      const types = typesOf(answer.data.errors);
      return err(
        types.length > 0 ? new GitHubGraphQLError(types) : new GitHubValidationError(['node']),
      );
    }
    tally = counted(tally, answer.data.data.cost);
    items = [...items, ...next.items];
    cursor = nextCursor(next.pageInfo, seen);
  }
  return cursor.success ? ok({ items, tally }) : cursor;
}

function readOf(node: ListNode, items: readonly ListItemNode[]): ListRead {
  const { id, name, description, isPrivate } = node;
  return { id, name, description, isPrivate, items };
}

/** Every list of the viewer with every item; on any failure, the error and nothing else. */
export async function readViewerLists(
  client: GraphQLClient,
): Promise<Result<ListsRead, ListsReadError>> {
  let lists: readonly ListRead[] = [];
  let tally: Tally = { requests: 0, cost: null };
  let seen: ReadonlySet<string> = new Set();
  let after: string | null = null;
  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const answer = await listsPage(client, after);
    if (!answer.success) {
      return answer;
    }
    tally = counted(tally, answer.data.cost);
    for (const node of answer.data.lists.nodes) {
      const items = await allItems(client, node, tally);
      if (!items.success) {
        return items;
      }
      tally = items.data.tally;
      lists = [...lists, readOf(node, items.data.items)];
    }
    const next = nextCursor(answer.data.lists.pageInfo, seen);
    if (!next.success || next.data === null) {
      return next.success ? ok({ lists, ...tally }) : next;
    }
    seen = new Set([...seen, next.data]);
    after = next.data;
  }
  return err(new GitHubValidationError(['viewer.lists.pageInfo']));
}
