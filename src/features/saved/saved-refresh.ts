// The metadata refresh of saved repositories (FR-19, T3.24; PRD 3.5). Saved repositories have no
// GitHub list, so their `repos` rows are refreshed over GraphQL, at most 100 per request: by node
// id, or by full name with aliases when the node id is unknown (Gate G6 interim default). It runs
// with the full reconcile (D16); the corpus sync wires it in. A saved repository that is also
// starred or owned is left to the REST sync. All requests are sent, one after the other, before
// anything is written: a network error, a rate limit or general GraphQL errors return the error
// and change nothing, like an interrupted run. Then one transaction writes the answers: fresh
// metadata (status active, so a gone repository that exists again comes back), or, only for an
// item GitHub answered with null, `gone` with `goneAt` (kept from the first time). User data is
// never touched. A node of another repository or of a wrong shape, or a repository unsaved in
// the meantime, is skipped. Logs carry counts only. The run's abort signal reaches every request,
// and a stopped run sends no further request and writes nothing (review L1). When more than half
// of over 20 repositories come back missing, nothing is marked gone: that looks like a GitHub
// incident, an SSO or IP block, or another account's token, not like deletions (review L2).
import { GitHubNetworkError, type GitHubApiError } from '@/features/github-api/errors';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import {
  MAX_REPOS_PER_REQUEST,
  lookupReposByFullName,
  lookupReposByNodeId,
  type RepoLookup,
  type RepoLookupBatch,
} from '@/features/github-api/repo-nodes-api';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { repoRecordSchema } from '@/shared/db/schema';
import type { GitHubRepoFields, IsoDateTime, Repo } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';

export const SAVED_REFRESH_BATCH = MAX_REPOS_PER_REQUEST;
/** Review L2: more missing answers than this share of more than MIN targets marks none gone. */
export const MISSING_BUDGET = { minTargets: 20, maxShare: 0.5 } as const;

export interface SavedRefreshDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GraphQLClient;
  readonly clock: Clock;
  readonly logger?: Logger;
  /** Repositories per request; at most (and by default) 100. */
  readonly batchSize?: number;
  /** The run's signal: stops the refresh between and during requests (review L1). */
  readonly signal?: AbortSignal;
}

export interface SavedRefreshResult {
  /** Saved repositories that are neither starred nor owned. */
  readonly targets: number;
  readonly requests: number;
  readonly refreshed: number;
  /** Answered with null by GitHub: deleted, private now, or out of reach. */
  readonly gone: number;
  readonly skipped: number;
  /** The sum of `rateLimit.cost`; null when GitHub reported none. */
  readonly cost: number | null;
}

export type SavedRefreshError =
  GitHubApiError | { readonly code: 'storage'; readonly messageKey: MessageKey };

const STORAGE_ERROR: SavedRefreshError = { code: 'storage', messageKey: 'errors.sync.storage' };
const NO_SOURCES = { starred: false, owned: false } as const;
const NOT_SEEN = { starredRunId: null, ownedRunId: null } as const;

interface Target {
  readonly repoId: number;
  readonly nodeId: string | null;
  readonly fullName: string;
}

interface Answer {
  readonly target: Target;
  readonly lookup: RepoLookup;
}

interface Fetched {
  readonly answers: readonly Answer[];
  readonly requests: number;
  readonly cost: number | null;
}

type Outcome = 'refreshed' | 'gone' | 'skipped';

interface Decision {
  readonly outcome: Outcome;
  readonly row: Repo | null;
}

const hasGitHubSource = (row: Repo | undefined) =>
  row !== undefined && (row.sources.starred || row.sources.owned);

/** The live saved repositories to refresh, with the node id and name of their row if any. */
function readTargets(db: RepoOrganizerDb): Promise<readonly Target[]> {
  return db.transaction('r', db.savedRepos, db.repos, async () => {
    const saved = await db.savedRepos.filter(isLive).toArray();
    const rows = await db.repos.bulkGet(saved.map((record) => record.repoId));
    return saved.flatMap((record, index) => {
      const row = rows[index];
      if (hasGitHubSource(row)) {
        return [];
      }
      const nodeId = row?.nodeId ?? record.nodeId;
      return [{ repoId: record.repoId, nodeId, fullName: row?.fullName ?? record.fullName }];
    });
  });
}

function chunks<T>(items: readonly T[], size: number): readonly (readonly T[])[] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

function lookUp(
  client: GraphQLClient,
  batch: readonly Target[],
  signal: AbortSignal | undefined,
): Promise<Result<RepoLookupBatch, GitHubApiError>> {
  const options = signal === undefined ? {} : { signal };
  const nodeIds = batch.flatMap((target) => (target.nodeId === null ? [] : [target.nodeId]));
  return nodeIds.length === batch.length
    ? lookupReposByNodeId(client, nodeIds, options)
    : lookupReposByFullName(
        client,
        batch.map((target) => target.fullName),
        options,
      );
}

const STOPPED = new GitHubNetworkError(true);

/** Every batch, serially; the first failure, or a stop, is returned and nothing else is asked. */
async function fetchAll(
  client: GraphQLClient,
  targets: readonly Target[],
  size: number,
  signal: AbortSignal | undefined,
): Promise<Result<Fetched, GitHubApiError>> {
  const byNode = targets.filter((target) => target.nodeId !== null);
  const byName = targets.filter((target) => target.nodeId === null);
  const batches = [...chunks(byNode, size), ...chunks(byName, size)];
  let answers: readonly Answer[] = [];
  let cost: number | null = null;
  for (const batch of batches) {
    if (signal?.aborted === true) {
      return err(STOPPED);
    }
    const result = await lookUp(client, batch, signal);
    if (!result.success) {
      return result;
    }
    const { items } = result.data;
    const invalid: RepoLookup = { kind: 'invalid', paths: ['(missing)'] };
    answers = [
      ...answers,
      ...batch.map((target, index) => ({ target, lookup: items[index] ?? invalid })),
    ];
    cost = result.data.cost === null ? cost : (cost ?? 0) + result.data.cost;
  }
  return ok({ answers, requests: batches.length, cost });
}

function refreshedRow(row: Repo | undefined, fields: GitHubRepoFields): Repo {
  return {
    ...fields,
    starredAt: row?.starredAt ?? null,
    sources: row?.sources ?? NO_SOURCES,
    seen: row?.seen ?? NOT_SEEN,
    status: 'active',
    goneAt: null,
  };
}

/** Review L2: whether the missing answers look like deletions, not like an outage or a block. */
function trustsMissing(answers: readonly Answer[]): boolean {
  const missing = answers.filter((answer) => answer.lookup.kind === 'missing').length;
  return (
    answers.length <= MISSING_BUDGET.minTargets ||
    missing <= answers.length * MISSING_BUDGET.maxShare
  );
}

function decide(
  answer: Answer,
  row: Repo | undefined,
  stillSaved: boolean,
  at: IsoDateTime | null,
): Decision {
  const { lookup, target } = answer;
  const untrusted = lookup.kind === 'missing' && at === null;
  if (!stillSaved || hasGitHubSource(row) || lookup.kind === 'invalid' || untrusted) {
    return { outcome: 'skipped', row: null };
  }
  if (lookup.kind === 'missing' && at !== null) {
    const marked =
      row === undefined || row.status === 'gone'
        ? null
        : { ...row, status: 'gone' as const, goneAt: at };
    return { outcome: 'gone', row: marked };
  }
  if (lookup.kind !== 'found') {
    return { outcome: 'skipped', row: null };
  }
  return lookup.repo.id === target.repoId
    ? { outcome: 'refreshed', row: refreshedRow(row, lookup.repo) }
    : { outcome: 'skipped', row: null };
}

/**
 * Writes the answers in one transaction, re-reading the saved state and the rows first; `at` is
 * null when missing answers must not mark anything gone (review L2).
 */
function writeAnswers(
  db: RepoOrganizerDb,
  answers: readonly Answer[],
  at: IsoDateTime | null,
): Promise<readonly Outcome[]> {
  return db.transaction('rw', db.repos, db.savedRepos, async () => {
    const ids = answers.map((answer) => answer.target.repoId);
    const saved = await db.savedRepos.bulkGet(ids);
    const rows = await db.repos.bulkGet(ids);
    const decisions = answers.map((answer, index) => {
      const record = saved[index];
      return decide(answer, rows[index], record !== undefined && isLive(record), at);
    });
    const valid = decisions.map((decision) =>
      decision.row === null || repoRecordSchema.safeParse(decision.row).success
        ? decision
        : { outcome: 'skipped' as const, row: null },
    );
    await db.repos.bulkPut(
      valid.flatMap((decision) => (decision.row === null ? [] : [decision.row])),
    );
    return valid.map((decision) => decision.outcome);
  });
}

/** Refreshes the metadata of every saved repository; on any failure nothing is written. */
export async function refreshSavedRepos(
  deps: SavedRefreshDeps,
): Promise<Result<SavedRefreshResult, SavedRefreshError>> {
  const log = deps.logger ?? sharedLogger;
  const size = Math.min(Math.max(1, deps.batchSize ?? SAVED_REFRESH_BATCH), SAVED_REFRESH_BATCH);
  try {
    const targets = await readTargets(deps.db);
    const fetched = await fetchAll(deps.client, targets, size, deps.signal);
    if (!fetched.success || deps.signal?.aborted === true) {
      const error = fetched.success ? STOPPED : fetched.error;
      log.warn('The saved repository refresh failed; nothing was changed.', { code: error.code });
      return err(error);
    }
    const trusted = trustsMissing(fetched.data.answers);
    if (!trusted) {
      log.warn('Most saved repositories came back missing; none was marked gone.', {
        targets: targets.length,
      });
    }
    const at = trusted ? new Date(deps.clock.now()).toISOString() : null;
    const outcomes = await writeAnswers(deps.db, fetched.data.answers, at);
    const count = (outcome: Outcome) => outcomes.filter((each) => each === outcome).length;
    const { requests, cost } = fetched.data;
    const result = {
      ...{ targets: targets.length, requests, refreshed: count('refreshed') },
      ...{ gone: count('gone'), skipped: count('skipped'), cost },
    };
    log.info('Refreshed saved repositories.', { ...result });
    return ok(result);
  } catch {
    log.warn('The saved repository refresh could not use the database.');
    return err(STORAGE_ERROR);
  }
}
