// The GraphQL documents and answer schemas of the read-only Lists import (T4.10; PRD 3.8, GNF
// Q2). There is no mapping from a repository to its lists, so the import reads lists, then their
// items: `viewer.lists` with the first 100 items of each list, then `node(id:)` for each further
// page of 100 items. Only the fields the import needs are asked for, and every answer passes Zod.
// These are queries: the extension never sends a Lists mutation before Phase 9 (and only after a
// preview there). Variables carry every value; nothing is spliced into a document.
import { z } from 'zod';

/** GitHub returns at most 100 nodes per connection page. */
export const LISTS_PAGE_SIZE = 100;

const RATE_LIMIT = 'rateLimit { cost remaining resetAt }';
const PAGE_INFO = 'pageInfo { hasNextPage endCursor }';
const ITEMS = [
  PAGE_INFO,
  'nodes { __typename ... on Repository { id databaseId nameWithOwner } }',
].join(' ');

export const VIEWER_LISTS_QUERY = [
  'query ViewerLists($after: String) {',
  `  ${RATE_LIMIT}`,
  '  viewer {',
  `    lists(first: ${String(LISTS_PAGE_SIZE)}, after: $after) {`,
  `      ${PAGE_INFO}`,
  `      nodes { id name description isPrivate items(first: ${String(LISTS_PAGE_SIZE)}) { ${ITEMS} } }`,
  '    }',
  '  }',
  '}',
].join('\n');

export const LIST_ITEMS_QUERY = [
  'query ListItems($id: ID!, $after: String) {',
  `  ${RATE_LIMIT}`,
  `  node(id: $id) { __typename ... on UserList { items(first: ${String(LISTS_PAGE_SIZE)}, after: $after) { ${ITEMS} } } }`,
  '}',
].join('\n');

export interface PageInfo {
  readonly hasNextPage: boolean;
  readonly endCursor: string | null;
}

export interface ListItemNode {
  readonly nodeId: string;
  /** The REST id (`databaseId`); null when GitHub gave none. */
  readonly repoId: number | null;
  readonly fullName: string;
}

export interface ItemsPage {
  readonly pageInfo: PageInfo;
  readonly items: readonly ListItemNode[];
}

export interface ListNode {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly isPrivate: boolean;
  readonly items: ItemsPage;
}

export interface ViewerListsAnswer {
  readonly cost: number | null;
  /** Null when GitHub refused the field (see lists-read.ts for how that is read). */
  readonly lists: { readonly pageInfo: PageInfo; readonly nodes: readonly ListNode[] } | null;
}

export interface ListItemsAnswer {
  readonly cost: number | null;
  /** Null when the list is gone (or not a list). */
  readonly items: ItemsPage | null;
}

const costSchema = z
  .object({ cost: z.number().int().nonnegative() })
  .nullable()
  .optional()
  .transform((rateLimit) => rateLimit?.cost ?? null);

const pageInfoSchema = z.object({
  hasNextPage: z.boolean(),
  endCursor: z.string().max(500).nullable(),
});

const repositorySchema = z.object({
  __typename: z.literal('Repository'),
  id: z.string().min(1).max(100),
  databaseId: z.number().int().positive().nullable(),
  nameWithOwner: z.string().max(140),
});

// UserListItems holds repositories only today; another type is skipped, not an error.
const otherItemSchema = z.object({
  __typename: z
    .string()
    .max(100)
    .refine((type) => type !== 'Repository'),
});

const itemsPageSchema = z
  .object({
    pageInfo: pageInfoSchema,
    nodes: z.array(z.union([repositorySchema, otherItemSchema]).nullable()).max(LISTS_PAGE_SIZE),
  })
  .transform((page): ItemsPage => ({
    pageInfo: page.pageInfo,
    items: page.nodes.flatMap((node) =>
      node !== null && 'id' in node
        ? [{ nodeId: node.id, repoId: node.databaseId, fullName: node.nameWithOwner }]
        : [],
    ),
  }));

const listNodeSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(100),
  description: z.string().max(1000).nullable(),
  isPrivate: z.boolean(),
  items: itemsPageSchema,
});

export const viewerListsSchema: z.ZodType<ViewerListsAnswer> = z
  .object({
    rateLimit: costSchema,
    viewer: z.object({
      lists: z
        .object({
          pageInfo: pageInfoSchema,
          nodes: z.array(listNodeSchema.nullable()).max(LISTS_PAGE_SIZE),
        })
        .nullable(),
    }),
  })
  .transform(({ rateLimit, viewer }) => ({
    cost: rateLimit,
    lists:
      viewer.lists === null
        ? null
        : {
            pageInfo: viewer.lists.pageInfo,
            nodes: viewer.lists.nodes.flatMap((node) => (node === null ? [] : [node])),
          },
  }));

export const listItemsSchema: z.ZodType<ListItemsAnswer> = z
  .object({
    rateLimit: costSchema,
    node: z.object({ __typename: z.literal('UserList'), items: itemsPageSchema }).nullable(),
  })
  .transform(({ rateLimit, node }) => ({ cost: rateLimit, items: node?.items ?? null }));
