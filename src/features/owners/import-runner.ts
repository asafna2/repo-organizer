// The star writes of an owner import (T7.23, FR-19, PRD 3.5, 3.8, R28). The pending stars of one
// batch go to GitHub one at a time, each in a slot of the write bucket every GitHub write shares
// (github-api/write-throttle.ts), and each success writes its row, membership and done item at
// once (import-batch-store.ts), so the database matches GitHub wherever the run stops. The
// service worker must not sleep for minutes: a slot further away than `maxWaitMs` ends the run as
// `waiting` until then, and the `import:resume` alarm (import-scheduler.ts) runs it again. The
// names come from the confirmation; a run after a restart lists the owner again, and a repository
// it no longer lists fails. A refused repository fails and the run goes on; a secondary limit
// (403) pauses every writer and leaves the repository pending; a primary limit waits for its
// reset, a network failure a minute. No token, a revoked one or no Starring write fails what is
// left, so the batch can be undone (undo waits until no item is pending).
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { collectOwnerRepos } from '@/features/github-api/owner-repos-api';
import { starRepo } from '@/features/github-api/starred-api';
import type { WriteThrottle } from '@/features/github-api/write-throttle';
import type { GitHubRepoFields, ImportBatch } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';
import type { ImportBatchStore } from './import-batch-store';

/** The longest wait for a slot done in the service worker; a longer one goes to the alarm. */
export const IMPORT_MAX_WAIT_MS = 10_000;
/** After a network failure or a failed local write, the run tries again this much later. */
export const RETRY_SOON_MS = 60_000;

export interface ImportRunDeps {
  readonly store: ImportBatchStore;
  /** The REST client of the stored token; null when there is none. */
  readonly client: () => Promise<GitHubClient | null>;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars: () => Promise<boolean>;
  readonly throttle: WriteThrottle;
  readonly clock: Clock;
  /** IMPORT_MAX_WAIT_MS by default. */
  readonly maxWaitMs?: number;
  readonly logger?: Logger;
}

export type RunOutcome =
  | { readonly status: 'done' }
  /** Try again at `retryAt`: the bucket's next slot, a pause, or a retry after a failure. */
  | { readonly status: 'waiting'; readonly retryAt: number }
  /** What was left failed, for this reason; nothing waits any more. */
  | { readonly status: 'stopped'; readonly messageKey: MessageKey };

const DONE: RunOutcome = { status: 'done' };

function waiting(retryAt: number): RunOutcome {
  return { status: 'waiting', retryAt };
}

function pendingStars(batch: ImportBatch): readonly number[] {
  return batch.items
    .filter((item) => item.action === 'star' && item.status === 'pending')
    .map((item) => item.repoId);
}

async function stopAll(
  deps: ImportRunDeps,
  batchId: string,
  repoIds: readonly number[],
  messageKey: MessageKey,
): Promise<RunOutcome> {
  await deps.store.setStatus(batchId, repoIds, 'failed');
  (deps.logger ?? sharedLogger).warn('An owner import stopped.', { count: repoIds.length });
  return { status: 'stopped', messageKey };
}

/** A refusal every later request would meet too: no token, a revoked one, no permission. */
function stopKeyOf(error: GitHubApiError): MessageKey | null {
  if (error instanceof GitHubAuthError) {
    return 'errors.github.auth';
  }
  return error instanceof GitHubHttpError && error.status === 403
    ? 'errors.ownerImport.noStarPermission'
    : null;
}

/**
 * When a failure that is no stop lets a run (stars or undo) try again: a rate limit at the end of
 * the pause it put on the bucket, a network failure a minute later; null for a failure of one
 * repository.
 */
export async function retryAtOf(
  deps: Pick<ImportRunDeps, 'clock' | 'throttle'>,
  error: GitHubApiError,
): Promise<number | null> {
  const now = deps.clock.now();
  if (error instanceof GitHubRateLimitError) {
    return Math.max(error.resetAt, now);
  }
  if (error instanceof GitHubSecondaryRateLimitError) {
    return deps.throttle.nextSlotAt();
  }
  return error instanceof GitHubNetworkError ? now + RETRY_SOON_MS : null;
}

async function readyClient(deps: ImportRunDeps): Promise<Result<GitHubClient, MessageKey>> {
  if (!(await deps.canWriteStars())) {
    return err('errors.ownerImport.noStarPermission');
  }
  const client = await deps.client();
  return client === null ? err('errors.sync.noToken') : ok(client);
}

/** The names of the pending repositories: from the confirmation, else the owner's listing. */
async function namesOf(
  deps: ImportRunDeps,
  client: GitHubClient,
  batch: ImportBatch,
  pending: readonly number[],
  known: ReadonlyMap<number, GitHubRepoFields>,
): Promise<Result<ReadonlyMap<number, GitHubRepoFields>, RunOutcome>> {
  if (pending.every((id) => known.has(id))) {
    return ok(known);
  }
  const listed = await collectOwnerRepos(client, batch.ownerLogin, new Set(pending));
  if (!listed.success) {
    const stop = stopKeyOf(listed.error);
    if (stop !== null) {
      return err(await stopAll(deps, batch.id, pending, stop));
    }
    const missing = listed.error instanceof GitHubHttpError && listed.error.status === 404;
    const retryAt = await retryAtOf(deps, listed.error);
    return err(
      missing
        ? await stopAll(deps, batch.id, pending, 'errors.ownerImport.notFound')
        : waiting(retryAt ?? deps.clock.now() + RETRY_SOON_MS),
    );
  }
  const gone = pending.filter((id) => !listed.data.repos.has(id));
  if (gone.length > 0) {
    await deps.store.setStatus(batch.id, gone, 'failed');
  }
  return ok(listed.data.repos);
}

/** What one answer means for the run: null to go on with the next repository. */
async function settle(
  deps: ImportRunDeps,
  batchId: string,
  repo: GitHubRepoFields,
  result: Result<void, GitHubApiError>,
  rest: readonly number[],
): Promise<RunOutcome | null> {
  if (result.success) {
    const recorded = await deps.store.recordStarred(batchId, repo);
    return recorded.success ? null : waiting(deps.clock.now() + RETRY_SOON_MS);
  }
  const stop = stopKeyOf(result.error);
  if (stop !== null) {
    return stopAll(deps, batchId, rest, stop);
  }
  const retryAt = await retryAtOf(deps, result.error);
  if (retryAt !== null) {
    return waiting(retryAt);
  }
  await deps.store.setStatus(batchId, [repo.id], 'failed');
  return null;
}

async function starEach(
  deps: ImportRunDeps,
  client: GitHubClient,
  batch: ImportBatch,
  pending: readonly number[],
  names: ReadonlyMap<number, GitHubRepoFields>,
): Promise<RunOutcome> {
  const maxWaitMs = deps.maxWaitMs ?? IMPORT_MAX_WAIT_MS;
  for (const [index, repoId] of pending.entries()) {
    const repo = names.get(repoId);
    if (repo !== undefined) {
      const slot = await deps.throttle.take({ maxWaitMs });
      if (slot.kind !== 'granted') {
        return waiting(slot.kind === 'deferred' ? slot.retryAt : deps.clock.now());
      }
      const result = await starRepo(client, repo.fullName);
      await deps.throttle.report(result);
      const outcome = await settle(deps, batch.id, repo, result, pending.slice(index));
      if (outcome !== null) {
        return outcome;
      }
    }
  }
  return DONE;
}

/** Runs the pending stars of one batch until they are done, it must wait, or it stops. */
export async function runBatchStars(
  deps: ImportRunDeps,
  batch: ImportBatch,
  known: ReadonlyMap<number, GitHubRepoFields> = new Map(),
): Promise<RunOutcome> {
  const pending = pendingStars(batch);
  if (pending.length === 0) {
    return DONE;
  }
  const client = await readyClient(deps);
  if (!client.success) {
    return stopAll(deps, batch.id, pending, client.error);
  }
  const names = await namesOf(deps, client.data, batch, pending, known);
  return names.success ? starEach(deps, client.data, batch, pending, names.data) : names.error;
}
