// Reconcile (PRD 3.5): when a full run of a source completes, the stored repositories that the
// source listed before, but this run did not see, are candidates to lose that source. Up to 20
// starred candidates per run are checked one by one against GitHub: a 404 removes the star at
// once. A candidate nobody checked is removed only when a second complete run misses it too (the
// first miss marks it), at most a budget per run, and never after a run that skipped items it
// could not identify (review H1). A repository left with no source is marked `gone`, unless it is
// saved in the extension (FR-19): saved repositories have no GitHub list, so missing from the
// starred and owned lists says nothing about them. A gone repository without user data is deleted
// after 30 days. Both checks read the user data tables by default (user-data-probe.ts), inside
// the transaction that writes, so callers cannot forget them; tests may inject probes. Only a
// completed run calls this.
import type { Table } from 'dexie';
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
import { retireUnsourced } from './unsourced-repos';
import {
  createSavedProbe,
  createUserDataProbe,
  userDataTables,
  type UserDataProbe,
} from './user-data-probe';

export type { UserDataProbe } from './user-data-probe';

/** PRD 3.5: the star checks a run may send for suspected removals. */
export const MAX_VERIFIED_REMOVALS = 20;
/** Unchecked removals per run: this share of the source's records, and at least 20 (H1). */
export const UNCHECKED_REMOVAL_SHARE = 0.05;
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
  /**
   * The tables the probes read: the plan and the purge hold them in their read-write
   * transactions (review M7). The user data tables of the probes by default (userDataTables),
   * the folder and follow-up tables included.
   */
  readonly userTables?: readonly Table[];
}

export interface ReconcileOptions {
  /** False when the run skipped items it could not identify: nothing unchecked is removed. */
  readonly clean?: boolean;
}

export interface ReconcileResult {
  /** Stored repositories with the source that the run did not see. */
  readonly candidates: number;
  /** Star checks sent. */
  readonly verified: number;
  /** Candidates that keep the source this run (confirmed, unchecked, or past the budget). */
  readonly kept: number;
  /** Kept candidates missed for the first time: the next complete run that misses them removes. */
  readonly marked: number;
  readonly removed: number;
  /** Removed repositories left with no source, now marked gone (never a saved one). */
  readonly gone: number;
}

const MISSED_PREFIX = 'missed:';

/** The `seen` run id of a repository that the complete run `runId` missed and kept unchecked. */
export function missedBy(runId: string): string {
  return `${MISSED_PREFIX}${runId}`;
}

function seenRunId(repo: Repo, source: CorpusSource): string | null {
  return source === 'starred' ? repo.seen.starredRunId : repo.seen.ownedRunId;
}

function isMissedMark(seen: string | null): boolean {
  return seen?.startsWith(MISSED_PREFIX) === true;
}

function withSeenRun(repo: Repo, source: CorpusSource, runId: string): Repo {
  const seen =
    source === 'starred'
      ? { ...repo.seen, starredRunId: runId }
      : { ...repo.seen, ownedRunId: runId };
  return { ...repo, seen };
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

/** The tables a reconcile transaction holds: `repos` and the tables its probes read. */
function transactionTables(deps: ReconcileDeps): readonly Table[] {
  return [deps.db.repos, ...(deps.userTables ?? userDataTables(deps.db))];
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
  /** Ids GitHub answered 404 for: no longer starred. */
  readonly gone: readonly number[];
  /** Ids GitHub answered 204 for: still starred. */
  readonly starred: readonly number[];
  readonly verified: number;
}

/** Checks each star in order (204 still starred, 404 removed); a failed check tells nothing. */
async function checkStars(client: GitHubClient, toCheck: readonly Repo[]): Promise<Checks> {
  let checks: Checks = { gone: [], starred: [], verified: 0 };
  for (const repo of toCheck) {
    const answer = await isRepoStarred(client, repo.fullName);
    checks = { ...checks, verified: checks.verified + 1 };
    if (!answer.success && stopsChecks(answer.error)) {
      return checks;
    }
    if (answer.success) {
      checks = answer.data
        ? { ...checks, starred: [...checks.starred, repo.id] }
        : { ...checks, gone: [...checks.gone, repo.id] };
    }
  }
  return checks;
}

interface Plan {
  readonly remove: readonly number[];
  /** First misses, marked so that the next complete run that misses them removes them. */
  readonly mark: readonly number[];
  /** Unchecked unclean candidates, or second misses past the budget: kept for a later run. */
  readonly waiting: number;
}

interface PlanInput {
  readonly candidates: readonly Repo[];
  readonly checks: Checks;
  readonly source: CorpusSource;
  readonly runId: string;
  readonly clean: boolean;
  readonly budget: number;
}

function planRemovals(input: PlanInput): Plan {
  const { candidates, checks, source, runId } = input;
  const checked = new Set([...checks.gone, ...checks.starred]);
  const unchecked = candidates.filter((repo) => !checked.has(repo.id));
  if (!input.clean) {
    return { remove: checks.gone, mark: [], waiting: unchecked.length };
  }
  const seenOf = (repo: Repo) => seenRunId(repo, source);
  const second = unchecked.filter(
    (repo) => isMissedMark(seenOf(repo)) && seenOf(repo) !== missedBy(runId),
  );
  const allowed = second.slice(0, input.budget).map((repo) => repo.id);
  const first = unchecked.filter((repo) => !isMissedMark(seenOf(repo))).map((repo) => repo.id);
  return {
    remove: [...checks.gone, ...allowed],
    mark: first,
    waiting: second.length - allowed.length,
  };
}

interface Applied {
  readonly removed: readonly Repo[];
  readonly marked: readonly Repo[];
}

/**
 * Writes the plan in one transaction onto the records as they are now (review M7): a record that
 * lost the source or that the run saw in the meantime is left alone. Every removal, checked or
 * not, asks the saved probe in the same transaction, so a saved repository never turns gone.
 */
function applyPlan(
  deps: ReconcileDeps,
  source: CorpusSource,
  runId: string,
  plan: Plan,
): Promise<Applied> {
  const repos = createRepoStore(deps.db, deps.logger);
  const at = new Date(deps.clock.now()).toISOString();
  const isSaved = deps.isSaved ?? createSavedProbe(deps.db);
  return deps.db.transaction('rw', transactionTables(deps), async () => {
    const fresh = await repos.findByIds([...plan.remove, ...plan.mark]);
    const unseen = (id: number): readonly Repo[] => {
      const repo = fresh.get(id);
      return repo?.sources[source] === true && seenRunId(repo, source) !== runId ? [repo] : [];
    };
    const leaving = plan.remove.flatMap(unseen);
    const saved = await isSaved(leaving.map((repo) => repo.id));
    const removed = leaving.map((repo) => withoutSource(repo, source, at, saved.has(repo.id)));
    const marked = plan.mark
      .flatMap(unseen)
      .map((repo) => withSeenRun(repo, source, missedBy(runId)));
    await repos.putMany([...removed, ...marked]);
    return { removed, marked };
  });
}

function removalBudget(sourceCount: number): number {
  return Math.max(MAX_VERIFIED_REMOVALS, Math.ceil(sourceCount * UNCHECKED_REMOVAL_SHARE));
}

/**
 * Removes `source` from the repositories the completed run `runId` did not see, as the header
 * describes. Starred candidates are checked in id order, up to the limit.
 */
export async function reconcileSource(
  deps: ReconcileDeps,
  source: CorpusSource,
  runId: string,
  options: ReconcileOptions = {},
): Promise<ReconcileResult> {
  const listed = (await createRepoStore(deps.db, deps.logger).findAll()).filter(
    (repo) => repo.sources[source],
  );
  const candidates = listed.filter((repo) => seenRunId(repo, source) !== runId);
  const limit = source === 'starred' ? (deps.verifyLimit ?? MAX_VERIFIED_REMOVALS) : 0;
  const checks = await checkStars(deps.client, candidates.slice(0, limit));
  const clean = options.clean ?? true;
  const budget = removalBudget(listed.length);
  const plan = planRemovals({ candidates, checks, source, runId, clean, budget });
  const applied = await applyPlan(deps, source, runId, plan);
  const result = {
    candidates: candidates.length,
    verified: checks.verified,
    kept: candidates.length - applied.removed.length,
    marked: applied.marked.length,
    removed: applied.removed.length,
    gone: applied.removed.filter((repo) => repo.status === 'gone').length,
  };
  if (result.candidates > 0) {
    deps.logger.info('Reconciled a sync source.', {
      source,
      clean,
      waiting: plan.waiting,
      ...result,
    });
  }
  return result;
}

function isExpired(cutoff: number): (repo: Repo) => boolean {
  return (repo) =>
    repo.status === 'gone' && repo.goneAt !== null && Date.parse(repo.goneAt) <= cutoff;
}

/**
 * Deletes the repositories gone for 30 days or more that have no user data; returns the count.
 * The gone records are read, probed and deleted in one read-write transaction that also holds the
 * user tables, so a note written meanwhile is never orphaned (review M7). First, in the same
 * transaction, rows left with no source and no live save turn gone (review H1,
 * unsourced-repos.ts); their 30 days start now.
 */
export async function purgeGoneRepos(deps: ReconcileDeps): Promise<number> {
  const now = deps.clock.now();
  const cutoff = now - GONE_RETENTION_MS;
  const hasUserData = deps.hasUserData ?? createUserDataProbe(deps.db);
  const isSaved = deps.isSaved ?? createSavedProbe(deps.db);
  const at = new Date(now).toISOString();
  const doomed = await deps.db.transaction('rw', transactionTables(deps), async () => {
    const rows = await retireUnsourced(deps.db, await deps.db.repos.toArray(), at, isSaved);
    const expired = rows.filter(isExpired(cutoff));
    if (expired.length === 0) {
      return [];
    }
    const withData = await hasUserData(expired.map((repo) => repo.id));
    const ids = expired.filter((repo) => !withData.has(repo.id)).map((repo) => repo.id);
    await deps.db.repos.bulkDelete(ids);
    return ids;
  });
  if (doomed.length > 0) {
    deps.logger.info('Deleted gone repositories without user data.', { count: doomed.length });
  }
  return doomed.length;
}
