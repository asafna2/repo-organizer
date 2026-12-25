// D63 (the user's request of 2026-12-25): the user's own forks and their originals, for the
// views (repo-view.ts). An own fork is an active repository the user owns that GitHub marks as a
// fork (code review L6 of round 3: a status row may outlive it). Its original is the repository,
// among the ones the views are built from, whose full name in lower case is the `parentKey` of the
// fork's status row; without a status, a parent, or that repository, it has none. Review of
// 2026-12-25 (rule A): only a repository the library has counts as the original, active and
// starred, owned or saved in the extension, as isUnsorted and libraryReposOf count it, so an
// unstarred or gone row lends its stale tags to no fork. One level only: the views give a fork
// its original's own tags, never what the original inherits, so a chain or a cycle adds nothing.
// Several own forks may share one original: each links to it, and the original lists them all by
// name. Built once per call, in O(n) over the repositories.
import type { ForkStatus, Repo } from '@/shared/db/types';

/** One of the user's own forks of a repository, as that repository's details list it. */
export interface OwnForkRef {
  readonly id: number;
  readonly fullName: string;
  readonly forkStatus: ForkStatus;
}

export interface ForkLinks {
  /** The original of each own fork that has one, by the fork's id. */
  readonly originalOf: ReadonlyMap<number, Repo>;
  /** The own forks of each original, by the original's id, sorted by full name. */
  readonly forksOf: ReadonlyMap<number, readonly OwnForkRef[]>;
}

export const NO_FORK_LINKS: ForkLinks = { originalOf: new Map(), forksOf: new Map() };

/** An active fork the user owns: the only kind with a status, an original and its tags. */
export function isOwnFork(repo: Repo): boolean {
  return repo.status === 'active' && repo.isFork && repo.sources.owned;
}

/** The live saves of the extension, by repository id (repo-view's `savedAtByRepo` fits). */
export type SavedIds = Pick<ReadonlySet<number>, 'has'>;

const NONE_SAVED: SavedIds = new Set<number>();

/** Rule A: whether the library has the repository, so that it may be an original. */
function inLibrary(repo: Repo, saved: SavedIds): boolean {
  return (
    repo.status === 'active' && (repo.sources.starred || repo.sources.owned || saved.has(repo.id))
  );
}

interface ForkRow {
  readonly fork: Repo;
  readonly status: ForkStatus;
  readonly parentKey: string;
}

/** Of two repositories of the library with one name: the lower id. */
function preferred(kept: Repo, other: Repo): Repo {
  return other.id < kept.id ? other : kept;
}

/**
 * The repository of the library (rule A) of each wanted name in lower case, by that name; the
 * background's own lookup of an original on github.com shares it (inject/original-tags.ts).
 */
export function reposByName(
  repos: readonly Repo[],
  wanted: ReadonlySet<string>,
  saved: SavedIds = NONE_SAVED,
): ReadonlyMap<string, Repo> {
  const named = Map.groupBy(
    repos.filter((repo) => wanted.has(repo.fullName.toLowerCase()) && inLibrary(repo, saved)),
    (repo) => repo.fullName.toLowerCase(),
  );
  return new Map([...named].map(([key, list]) => [key, list.reduce(preferred)]));
}

function compareForks(a: OwnForkRef, b: OwnForkRef): number {
  const left = a.fullName.toLowerCase();
  const right = b.fullName.toLowerCase();
  return left < right ? -1 : left > right ? 1 : a.id - b.id;
}

/** Links each own fork to its original in the library, and each original to its own forks. */
export function linkForks(
  repos: readonly Repo[],
  forkByRepo: ReadonlyMap<number, ForkStatus>,
  saved: SavedIds = NONE_SAVED,
): ForkLinks {
  if (forkByRepo.size === 0) {
    return NO_FORK_LINKS;
  }
  const rows: readonly ForkRow[] = repos.flatMap((fork) => {
    const status = isOwnFork(fork) ? forkByRepo.get(fork.id) : undefined;
    const parentKey = status?.parentKey ?? null;
    return status === undefined || parentKey === null ? [] : [{ fork, status, parentKey }];
  });
  if (rows.length === 0) {
    return NO_FORK_LINKS;
  }
  const byName = reposByName(repos, new Set(rows.map((row) => row.parentKey)), saved);
  const pairs = rows.flatMap((row) => {
    const original = byName.get(row.parentKey);
    return original === undefined || original.id === row.fork.id ? [] : [{ ...row, original }];
  });
  const grouped = Map.groupBy(pairs, (pair) => pair.original.id);
  return {
    originalOf: new Map(pairs.map((pair) => [pair.fork.id, pair.original])),
    forksOf: new Map(
      [...grouped].map(([id, list]) => [
        id,
        list
          .map((pair) => ({
            id: pair.fork.id,
            fullName: pair.fork.fullName,
            forkStatus: pair.status,
          }))
          .toSorted(compareForks),
      ]),
    ),
  };
}
