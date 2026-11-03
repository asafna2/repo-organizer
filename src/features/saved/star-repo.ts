// T3.25: star a repository saved in the extension on GitHub, then end its saved state.
import type { UserStores } from '@/features/dashboard-ui/user-stores';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';

/** Why an action on GitHub failed, as the UI shows it. */
export interface ActionFailure {
  readonly messageKey: MessageKey;
  readonly status?: number;
}

export interface StarDeps {
  readonly stores: UserStores;
  readonly rest: () => Promise<GitHubClient | null>;
  readonly clock?: Clock;
}

export function starSavedRepo(
  deps: StarDeps,
  repo: { readonly id: number; readonly fullName: string },
): Promise<Result<void, ActionFailure>> {
  throw new Error(`not implemented: ${typeof deps} ${String(repo.id)}`);
}
