import type { StarredRepo } from '@/features/github-api/schemas';
import type { GitHubRepoFields, IsoDateTime, Repo } from '@/shared/db/types';

export type CorpusSource = 'starred' | 'owned';

export interface IncomingRepo {
  readonly fields: GitHubRepoFields;
  readonly starredAt: IsoDateTime | null;
}

export interface MergeContext {
  readonly source: CorpusSource;
  readonly runId: string;
}

export function fromStarred(items: readonly StarredRepo[]): readonly IncomingRepo[] {
  throw new Error(`not implemented: ${typeof items}`);
}

export function fromOwned(items: readonly GitHubRepoFields[]): readonly IncomingRepo[] {
  throw new Error(`not implemented: ${typeof items}`);
}

export function dedupeById(incoming: readonly IncomingRepo[]): readonly IncomingRepo[] {
  throw new Error(`not implemented: ${typeof incoming}`);
}

export function mergeRepos(
  existing: ReadonlyMap<number, Repo>,
  incoming: readonly IncomingRepo[],
  context: MergeContext,
): readonly Repo[] {
  throw new Error(`not implemented: ${typeof existing} ${typeof incoming} ${typeof context}`);
}
