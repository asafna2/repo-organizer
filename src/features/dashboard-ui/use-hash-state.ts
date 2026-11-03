import type { RepoQuery } from '@/features/search/query-state';

export interface HashStateApi {
  readonly route: string;
  readonly query: RepoQuery;
  readonly setQuery: (query: RepoQuery, options?: { readonly replace?: boolean }) => void;
  readonly navigate: (route: string) => void;
}

export function useHashState(): HashStateApi {
  throw new Error('not implemented');
}
