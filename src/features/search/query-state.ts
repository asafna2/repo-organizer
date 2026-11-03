import { DEFAULT_FILTERS, type RepoFilters } from './filters';
import { DEFAULT_SORT, type RepoSort } from './sort';

export interface RepoQuery {
  readonly text: string;
  readonly filters: RepoFilters;
  readonly sort: RepoSort;
}

export const DEFAULT_QUERY: RepoQuery = { text: '', filters: DEFAULT_FILTERS, sort: DEFAULT_SORT };

export const QUERY_LIMITS = {
  textLength: 200,
  languages: 20,
  languageLength: 50,
} as const;

export const DEFAULT_ROUTE = '/';

export interface HashState {
  readonly route: string;
  readonly query: RepoQuery;
}

export function parseQuery(params: URLSearchParams | string): RepoQuery {
  throw new Error(`not implemented: ${typeof params}`);
}

export function serializeQuery(query: RepoQuery): string {
  throw new Error(`not implemented: ${typeof query}`);
}

export function isDefaultQuery(query: RepoQuery): boolean {
  throw new Error(`not implemented: ${typeof query}`);
}

export function parseHash(hash: string): HashState {
  throw new Error(`not implemented: ${typeof hash}`);
}

export function formatHash(route: string, query: RepoQuery): string {
  throw new Error(`not implemented: ${typeof route} ${typeof query}`);
}
