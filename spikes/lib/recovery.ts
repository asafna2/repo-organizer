// Recovery helpers for the mutating Lists spikes (S1, S2, S3): a Ctrl+C abort flag
// that still lets finally run, retries with backoff for the cleanup steps, a star
// restore that re-reads the state to confirm it, and the cleanup report, which names
// a concrete manual step whenever something could not be put back.

import type { Client, IdSet, RepoRef } from './gh.ts';
import { err, messageOf, out, sleep, SpikeError } from './gh.ts';
import type { StarRestore } from './lists.ts';
import { CLEANUP_HINT, deleteTracked, isStarred, restoreStar, SETTLE_MS } from './lists.ts';

// ---------- Ctrl+C ----------

export type AbortFlag = {
  readonly aborted: () => boolean;
  // Throws a SpikeError after the first Ctrl+C; call it between steps and requests.
  readonly check: (next: string) => void;
};

const exitNow = (code: number): never => process.exit(code);

// First Ctrl+C: set the flag, so the running step stops at its next check and finally
// still cleans up. Second Ctrl+C: print the manual steps and exit at once.
export function createAbortFlag(manualSteps: readonly string[], exit: (code: number) => void = exitNow): AbortFlag {
  let aborted = false;
  const onSecond = (): void => {
    err('Second Ctrl+C: exiting now, without cleanup. Undo by hand:');
    manualSteps.forEach((line) => err(`  ${line}`));
    exit(130);
  };
  process.once('SIGINT', () => {
    aborted = true;
    err('Ctrl+C: stopping after the current request; cleanup still runs. Press Ctrl+C again to exit without cleanup.');
    process.once('SIGINT', onSecond);
  });
  return {
    aborted: () => aborted,
    check: (next) => {
      if (aborted) throw new SpikeError(`Stopped by Ctrl+C before: ${next}`);
    },
  };
}

// ---------- retries ----------

// 3 tries in total: the second 30 s after the first, the third 60 s after the second.
export const RETRY_DELAYS_MS: readonly number[] = [30_000, 60_000];

export type Attempt<T> = { readonly done: boolean; readonly value: T };

// Runs attempt until it reports done, waiting delays[i] between tries (never before the
// first). Returns the value of the last try. Used for cleanup after a rate limit or any
// other failure; a second Ctrl+C still exits during the waits.
export async function withRetries<T>(what: string, attempt: () => Promise<Attempt<T>>, delays: readonly number[] = RETRY_DELAYS_MS): Promise<T> {
  const result = await attempt();
  const [delay, ...rest] = delays;
  if (result.done || delay === undefined) return result.value;
  const left = rest.length + 1;
  out(`  ${what} did not finish; trying again in ${Math.round(delay / 1000)} s (${left} more ${left === 1 ? 'try' : 'tries'}).`);
  await sleep(delay);
  return withRetries(what, attempt, rest);
}

export type RetryTiming = { readonly delays: readonly number[]; readonly settleMs: number };
export const DEFAULT_TIMING: RetryTiming = { delays: RETRY_DELAYS_MS, settleMs: SETTLE_MS };

// finally-step: deletes every tracked list (each client in turn), retrying while any is left.
export function deleteTrackedWithRetries(clients: readonly Client[], created: IdSet, timing: RetryTiming = DEFAULT_TIMING): Promise<{ readonly remaining: number }> {
  return withRetries('Deleting the zz-spike lists', async () => {
    const result = await deleteTracked(clients, created);
    return { done: result.remaining === 0, value: result };
  }, timing.delays);
}

async function restoreOnce(client: Client, repoId: string, wanted: boolean, settleMs: number): Promise<Attempt<StarRestore>> {
  const result = await restoreStar(client, repoId, wanted);
  // Not changed means restoreStar has just read the state and found it right.
  if (!result.restored || !result.changed) return { done: result.restored, value: result };
  await sleep(settleMs);
  const now = await isStarred(client, repoId).catch((error: unknown) => messageOf(error));
  if (now === wanted) return { done: true, value: result };
  const seen = typeof now === 'string' ? `could not be read (${now})` : `is ${starLabel(now)}`;
  return { done: false, value: { restored: false, changed: true, detail: `after the restore the star state ${seen}` } };
}

// finally-step: puts the star state back, re-reads it to confirm, and retries with backoff.
export function restoreStarConfirmed(client: Client, repoId: string, wanted: boolean, timing: RetryTiming = DEFAULT_TIMING): Promise<StarRestore> {
  return withRetries('Restoring the star state', () => restoreOnce(client, repoId, wanted, timing.settleMs), timing.delays);
}

// ---------- report ----------

export const starLabel = (starred: boolean): string => (starred ? 'starred' : 'not starred');

// Printed before the first mutation, so the original state is on screen even if the run dies.
export function printStarBefore(starred: boolean): void {
  out(`Test repo star state before: ${starLabel(starred)}`);
}

// The spikes stop unless the repo starts out not starred (MEDIUM-4), so in practice
// wanted is false and the step is "unstar it".
export function manualStarStep(repo: RepoRef, wanted: boolean): string {
  return `Open https://github.com/${repo.fullName} and ${wanted ? 'star' : 'unstar'} it, so it is ${starLabel(wanted)} again.`;
}

export function manualSteps(repo: RepoRef, wanted: boolean): readonly string[] {
  return [CLEANUP_HINT, manualStarStep(repo, wanted)];
}

export function printCleanup(repo: RepoRef, remaining: number, star: StarRestore, wanted: boolean): void {
  out(`Cleanup: zz-spike lists left from this run: ${remaining}; star state restored: ${star.restored ? 'yes' : 'NO'}`);
  if (star.detail !== null) out(`  star restore: ${star.detail}`);
  if (remaining > 0) out(`  ${CLEANUP_HINT}`);
  if (!star.restored) out(`  Manual step: ${manualStarStep(repo, wanted)}`);
}
