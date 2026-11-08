// T3.25, FR-19: star a repository saved in the extension on GitHub (`PUT /user/starred`, which
// needs the optional Starring write permission), then end its saved state. The saved state ends
// in ONE place, `endSaveAfterStar`, through `saved.remove(repoId, { starred: true })`: one
// transaction gives the row its star and ends the save, so the row never lacks a source.
// Review L4: each refusal of GitHub has its own message; a rate limit says when to try again.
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

export interface StarDeps {
  readonly stores: UserStores;
  readonly rest: () => Promise<GitHubClient | null>;
  readonly clock?: Clock;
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
  const starred = await starRepo(client, repo.fullName);
  if (!starred.success) {
    return err(githubFailure(starred.error, 'errors.saved.starFailed'));
  }
  return endSaveAfterStar(deps.stores, repo.id);
}
