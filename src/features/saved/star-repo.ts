// T3.25, FR-19: star a repository saved in the extension on GitHub (`PUT /user/starred`, which
// needs the optional Starring write permission), then end its saved state. The saved state ends
// in ONE place, `endSaveAfterStar`: today it gives the row its star first and then ends the save,
// so the row never lacks a source in between. The Phase 3 logic fixes add
// `stores.saved.remove(repoId, { starred: true })`, which does both in one transaction; at the
// merge the body of `endSaveAfterStar` becomes that call.
import { createRepoStore } from '@/features/corpus/repo-store';
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import {
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import type { GitHubClient } from '@/features/github-api/http-client';
import { starRepo } from '@/features/github-api/starred-api';
import type { IsoDateTime } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import type { TranslateParams } from '@/shared/i18n/translate';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';

/** Why an action on GitHub failed, as the UI shows it: `t(messageKey, params)`. */
export interface ActionFailure {
  readonly messageKey: MessageKey;
  readonly params?: TranslateParams;
}

export const NO_TOKEN: ActionFailure = { messageKey: 'errors.saved.noToken' };
const STORAGE: ActionFailure = { messageKey: 'errors.userData.storage' };

/** The failure of a GitHub request; an unexpected status uses `httpKey` with `{status}`. */
export function githubFailure(error: GitHubApiError, httpKey: MessageKey): ActionFailure {
  if (error instanceof GitHubHttpError) {
    return { messageKey: httpKey, params: { status: error.status } };
  }
  if (error instanceof GitHubAuthError || error instanceof GitHubNetworkError) {
    return { messageKey: error.messageKey };
  }
  return { messageKey: 'errors.messaging.failed' };
}

export interface StarDeps {
  readonly stores: UserStores;
  readonly rest: () => Promise<GitHubClient | null>;
  readonly clock?: Clock;
}

/**
 * The one place the saved state ends after a star (T3.25). MERGE: replace the body with
 * `stores.saved.remove(repoId, { starred: true })` from the Phase 3 logic fixes.
 */
export async function endSaveAfterStar(
  stores: UserStores,
  repoId: number,
  at: IsoDateTime,
): Promise<Result<void, ActionFailure>> {
  try {
    const row = await stores.db.repos.get(repoId);
    if (row !== undefined) {
      const sources = { ...row.sources, starred: true };
      const starredAt = row.starredAt ?? at;
      await createRepoStore(stores.db).putMany([
        { ...row, sources, starredAt, status: 'active', goneAt: null },
      ]);
    }
  } catch {
    return err(STORAGE);
  }
  const ended = await stores.saved.remove(repoId);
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
  const at = new Date((deps.clock ?? systemClock).now()).toISOString();
  return endSaveAfterStar(deps.stores, repo.id, at);
}
