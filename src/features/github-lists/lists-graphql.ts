// The GraphQL documents and answer schemas of the read-only Lists import (T4.10).
import { z } from 'zod';

/** GitHub returns at most 100 nodes per connection page. */
export const LISTS_PAGE_SIZE = 100;

export const VIEWER_LISTS_QUERY = 'query ViewerLists { viewer { login } }';
export const LIST_ITEMS_QUERY = 'query ListItems { viewer { login } }';

function notImplemented<T>(): z.ZodType<T> {
  return z.custom<T>(() => {
    throw new Error('not implemented');
  });
}

export interface PageInfo {
  readonly hasNextPage: boolean;
  readonly endCursor: string | null;
}

export interface ListItemNode {
  readonly nodeId: string;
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
  readonly lists: { readonly pageInfo: PageInfo; readonly nodes: readonly ListNode[] } | null;
}

export interface ListItemsAnswer {
  readonly cost: number | null;
  readonly items: ItemsPage | null;
}

export const viewerListsSchema: z.ZodType<ViewerListsAnswer> = notImplemented();
export const listItemsSchema: z.ZodType<ListItemsAnswer> = notImplemented();
