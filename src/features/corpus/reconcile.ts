// Reconcile (PRD 3.5): when a full run of a source completes, every stored repository that the
// source listed before, but this run did not see, loses that source. A star removed during the
// run shifts the pages and can hide an item that is still starred, so up to 20 suspected star
// removals per run are first checked one by one against GitHub. A repository left with no
// source is marked `gone`, unless it is saved in the extension (FR-19): saved repositories have
// no GitHub list, so missing from the starred and owned lists says nothing about them. A gone
// repository without user data is deleted after 30 days. Both checks read the database by
// default (user-data-probe.ts), so callers cannot forget them; tests may inject probes.
// Only a completed run calls this: an interrupted run records no removal.
import {
  GitHubAuthError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { isRepoStarred } from '@/features/github-api/starred-api';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { IsoDateTime, Repo } from '@/shared/db/types';
import type { Logger } from '@/shared/logger';
import type { Clock } from '@/shared/time/clock';
import type { CorpusSource } from './merge-repos';
import { createRepoStore } from './repo-store';
import { createSavedProbe, createUserDataProbe, type UserDataProbe } from './user-data-probe';

export type { UserDataProbe } from './user-data-probe';

/** PRD 3.5: the star checks a run may send for suspected removals. */
export const MAX_VERIFIED_REMOVALS = 20;
/** PRD 3.5 "cleanup": a gone repository without user data is deleted after 30 days. */
export const GONE_RETENTION_MS = 30 * 24 * 60 * 60_000;

/** A probe that finds no user data (for tests that need the Phase 2 behavior). */
export const noUserData: UserDataProbe = () => Promise.resolve(new Set<number>());

export interface ReconcileDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly clock: Clock;
  readonly logger: Logger;
  /** The star checks per run; MAX_VERIFIED_REMOVALS by default. */
  readonly verifyLimit?: number;
  /** Which gone repositories have user data; the live tags, notes, links and saves by default. */
  readonly hasUserData?: UserDataProbe;
  /** Which repositories are saved in the extension; the live `savedRepos` by default. */
  readonly isSaved?: UserDataProbe;
}

export interface ReconcileResult {
  /** Stored repositories with the source that the run did not see. */
  readonly candidates: number;
  /** Star checks sent. */
  readonly verified: number;
  /** Candidates that keep the source: GitHub confirmed the star, or the check failed. */
  readonly kept: number;
  readonly removed: number;
  /** Removed repositories left with no source, now marked gone. */
  readonly gone: number;
}

function seenRunId(repo: Repo, source: CorpusSource): string | null {
  return source === 'starred' ? repo.seen.starredRunId : repo.seen.ownedRunId;
}

/**
 * The repository without `source`; marked gone at `at` when no source is left. A repository saved
 * in the extension (FR-19) keeps a source and stays active.
 */
export function withoutSource(
  repo: Repo,
  source: CorpusSource,
  at: IsoDateTime,
  saved = false,
): Repo {
  const sources =
    source === 'starred' ? { ...repo.sources, starred: false } : { ...repo.sources, owned: false };
  const gone = !sources.starred && !sources.owned && !saved;
  return {
    ...repo,
    sources,
    starredAt: source === 'starred' ? null : repo.starredAt,
    status: gone ? 'gone' : 'active',
    goneAt: gone ? at : null,
  };
}

/** A failure that every later check would repeat: stop checking and keep the rest. */
function stopsChecks(error: GitHubApiError): boolean {
  return (
    error instanceof GitHubAuthError ||
    error instanceof GitHubRateLimitError ||
    error instanceof GitHubSecondaryRateLimitError
  );
}

interface Checks {
  /** Ids that keep the source. */
  readonly kept: readonly number[];
  readonly verified: number;
}

/** Checks each star in order (204 still starred, 404 removed); a failed check keeps the star. */
async function checkStars(client: GitHubClient, toCheck: readonly Repo[]): Promise<Checks> {
  let kept: readonly number[] = [];
  for (const [index, repo] of toCheck.entries()) {
    const answer = await isRepoStarred(client, repo.fullName);
    if (!answer.success && stopsChecks(answer.error)) {
      const unchecked = toCheck.slice(index).map((rest) => rest.id);
      return { kept: [...kept, ...unchecked], verified: index + 1 };
    }
    if (!answer.success || answer.data) {
      kept = [...kept, repo.id];
    }
  }
  return { kept, verified: toCheck.length };
}

/**
 * Removes `source` from the repositories the completed run `runId` did not see. Starred
 * candidates are checked in id order, up to the limit; the ones past it are removed unchecked.
 */
export async function reconcileSource(
  deps: ReconcileDeps,
  source: CorpusSource,
  runId: string,
): Promise<ReconcileResult> {
  const repos = createRepoStore(deps.db, deps.logger);
  const candidates = (await repos.findAll()).filter(
    (repo) => repo.sources[source] && seenRunId(repo, source) !== runId,
  );
  const limit = source === 'starred' ? (deps.verifyLimit ?? MAX_VERIFIED_REMOVALS) : 0;
  const checks = await checkStars(deps.client, candidates.slice(0, limit));
  const kept = new Set(checks.kept);
  const at = new Date(deps.clock.now()).toISOString();
  const leaving = candidates.filter((repo) => !kept.has(repo.id));
  const isSaved = deps.isSaved ?? createSavedProbe(deps.db);
  const saved = await isSaved(leaving.map((repo) => repo.id));
  const removed = leaving.map((repo) => withoutSource(repo, source, at, saved.has(repo.id)));
  await repos.putMany(removed);
  const result = {
    candidates: candidates.length,
    verified: checks.verified,
    kept: checks.kept.length,
    removed: removed.length,
    gone: removed.filter((repo) => repo.status === 'gone').length,
  };
  if (result.candidates > 0) {
    deps.logger.info('Reconciled a sync source.', { source, ...result });
  }
  return result;
}

/** Deletes the repositories gone for 30 days or more that have no user data; returns the count. */
export async function purgeGoneRepos(deps: ReconcileDeps): Promise<number> {
  const repos = createRepoStore(deps.db, deps.logger);
  const cutoff = deps.clock.now() - GONE_RETENTION_MS;
  const expired = (await repos.findAll()).filter(
    (repo) => repo.status === 'gone' && repo.goneAt !== null && Date.parse(repo.goneAt) <= cutoff,
  );
  if (expired.length === 0) {
    return 0;
  }
  const hasUserData = deps.hasUserData ?? createUserDataProbe(deps.db);
  const withData = await hasUserData(expired.map((repo) => repo.id));
  const doomed = expired.filter((repo) => !withData.has(repo.id)).map((repo) => repo.id);
  await repos.deleteMany(doomed);
  deps.logger.info('Deleted gone repositories without user data.', { count: doomed.length });
  return doomed.length;
}
