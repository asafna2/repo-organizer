import type { RepoQuery } from './query-state';
import type { RepoView } from './repo-view';

export const MAX_QUERY_TOKENS = 16;

export function normalizeSearchText(text: string): string {
  throw new Error(`not implemented: ${typeof text}`);
}

export function tokenize(query: string): readonly string[] {
  throw new Error(`not implemented: ${typeof query}`);
}

export function matchesText(
  view: Pick<RepoView, 'searchText'>,
  tokens: readonly string[],
): boolean {
  throw new Error(`not implemented: ${typeof view} ${typeof tokens}`);
}

export function searchRepos(views: readonly RepoView[], text: string): readonly RepoView[] {
  throw new Error(`not implemented: ${typeof views} ${typeof text}`);
}

export function queryRepos(views: readonly RepoView[], query: RepoQuery): readonly RepoView[] {
  throw new Error(`not implemented: ${typeof views} ${typeof query}`);
}
