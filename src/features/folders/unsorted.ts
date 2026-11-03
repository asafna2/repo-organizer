// The "unsorted" queue (FR-07, T4.05).
import type { RepoView } from '@/features/search/repo-view';

function notImplemented(): never {
  throw new Error('not implemented');
}

export const isUnsorted: (view: RepoView) => boolean = notImplemented;

export const unsortedRepos: (views: readonly RepoView[]) => readonly RepoView[] = notImplemented;

export const countUnsorted: (views: readonly RepoView[]) => number = notImplemented;
