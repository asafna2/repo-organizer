// The destinations of a tab capture (T7.17, FR-17). Specified in capture-targets.test.ts.
import type { RepoView } from '@/features/search/repo-view';

export const CAPTURE_REPO_LIMIT = 8;

export function libraryReposOf(views: readonly RepoView[]): readonly RepoView[] {
  return views;
}

export function captureRepoOptions(
  library: readonly RepoView[],
  query: string,
): readonly RepoView[] {
  return query === '' ? [] : library;
}

export function pageRepoIdOf(url: string, library: readonly RepoView[]): number | null {
  return url === '' ? (library[0]?.id ?? null) : null;
}
