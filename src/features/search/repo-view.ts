import type { Repo } from '@/shared/db/types';

export interface RepoView extends Repo {
  readonly name: string;
  readonly nameKey: string;
  readonly searchText: string;
}

export function toRepoView(repo: Repo): RepoView {
  throw new Error(`not implemented: ${typeof repo}`);
}

export function buildRepoViews(repos: readonly Repo[]): readonly RepoView[] {
  throw new Error(`not implemented: ${typeof repos}`);
}
