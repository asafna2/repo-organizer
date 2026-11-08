// T3.25, FR-19: star a repository saved in the extension on GitHub (`PUT /user/starred`, which
// needs the optional Starring write permission), then end its saved state. The saved state ends
// in ONE place, `endSaveAfterStar`, through `saved.remove(repoId, { starred: true })`: one
// transaction gives the row its star and ends the save, so the row never lacks a source.
// Review L4: each refusal of GitHub has its own message; a rate limit says when to try again.
// T7.23: the PUT takes a slot of the write bucket every GitHub write shares and reports its
// answer to it. A click waits for a slot STAR_MAX_WAIT_MS at most; a slot further away (a paused
// bucket, or the hourly cap an import reached) sends nothing and says when to try again.
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  GitHubValidationError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { starRepo } from '@/features/github-api/starred-api';
import {
  getWriteThrottle,
  reportingWrites,
  type WriteThrottle,
} from '@/features/github-api/write-throttle';
import type { MessageKey } from '@/shared/i18n/en';
import type { TranslateParams } from '@/shared/i18n/translate';
import { err, ok, type Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';

/** Why an action on GitHub failed, as the UI shows it: `t(messageKey, params)`. */
export interface ActionFailure {
  readonly messageKey: MessageKey;
  readonly params?: TranslateParams;
  /** When to try again (epoch milliseconds): the UI shows it as `{time}` in its own locale. */
  readonly retryAt?: number;
}

export const NO_TOKEN: ActionFailure = { messageKey: 'errors.saved.noToken' };

/** Review M5: a write or a read of this browser's database threw (closed, quota). */
export const STORAGE_FAILURE: ActionFailure = { messageKey: 'errors.userData.storage' };

/** The failure of a GitHub request; an unexpected status uses `httpKey` with `{status}`. */
export function githubFailure(error: GitHubApiError, httpKey: MessageKey): ActionFailure {
  if (error instanceof GitHubHttpError) {
    return { messageKey: httpKey, params: { status: error.status } };
  }
  if (error instanceof GitHubRateLimitError) {
    return { messageKey: 'errors.saved.rateLimit', retryAt: error.resetAt };
  }
  if (error instanceof GitHubSecondaryRateLimitError) {
    return { messageKey: 'errors.saved.secondaryRateLimit' };
  }
  if (error instanceof GitHubNetworkError) {
    return { messageKey: 'errors.saved.network' };
  }
  if (error instanceof GitHubAuthError || error instanceof GitHubValidationError) {
    return { messageKey: error.messageKey };
  }
  return { messageKey: 'errors.saved.github' };
}

/** The longest wait for a write slot after a click; a later slot fails with when to try again. */
export const STAR_MAX_WAIT_MS = 10_000;

export interface StarDeps {
  readonly stores: UserStores;
  /** The write client of the stored token (no secondary retry in place); null without one. */
  readonly rest: () => Promise<GitHubClient | null>;
  readonly clock?: Clock;
  /** The bucket every GitHub write shares (T7.23); the one of this context by default. */
  readonly throttle?: WriteThrottle | undefined;
}

/** A write slot, waited for up to STAR_MAX_WAIT_MS; else the failure with when to try again. */
async function starSlot(throttle: WriteThrottle): Promise<Result<void, ActionFailure>> {
  const slot = await throttle.take({ maxWaitMs: STAR_MAX_WAIT_MS });
  if (slot.kind === 'granted') {
    return ok(undefined);
  }
  // Without a signal the take ends this way only when the slot is further away than the wait.
  const retryAt = slot.kind === 'deferred' ? slot.retryAt : await throttle.nextSlotAt();
  return err({ messageKey: 'errors.saved.writesBusy', retryAt });
}

/** The one place the saved state ends after a star (T3.25), with the star in the same write. */
export async function endSaveAfterStar(
  stores: UserStores,
  repoId: number,
): Promise<Result<void, ActionFailure>> {
  const ended = await stores.saved.remove(repoId, { starred: true });
  return ended.success ? ok(undefined) : err({ messageKey: ended.error.messageKey });
}

export async function starSavedRepo(
  deps: StarDeps,
  repo: { readonly id: number; readonly fullName: string },
): Promise<Result<void, ActionFailure>> {
  const client = await deps.rest();
  if (client === null) {
    return err(NO_TOKEN);
  }
  const throttle = deps.throttle ?? getWriteThrottle();
  const slot = await starSlot(throttle);
  if (!slot.success) {
    return slot;
  }
  const starred = await starRepo(reportingWrites(client, throttle), repo.fullName);
  if (!starred.success) {
    return err(githubFailure(starred.error, 'errors.saved.starFailed'));
  }
  return endSaveAfterStar(deps.stores, repo.id);
}
