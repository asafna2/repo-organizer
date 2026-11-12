// Try-out 2026-11-12 (D58): the quick save of the repository of a github.com page. It is the
// sidebar's "Save a repository" (save-by-name.ts: one alias query, then the save and the row)
// with no question about a destination, and its outcome becomes the dashboard route that opens the
// repository's details with the "just saved" mark. Code review M3: the background runs it
// (quick-save-handlers.ts), since Chrome closes the popup as soon as it loses the focus. A failure
// is typed, flat as the answer carries it: a missing or refused token can be fixed in the token
// settings, anything else is a message (not found, a rate limit with its time, the network).
// Messages are catalog keys, so a token never reaches the screen or the log.
import {
  saveRepoByName,
  type SaveByNameDeps,
  type SaveByNameOutcome,
} from '@/features/saved/save-by-name';
import { NO_TOKEN, STORAGE_FAILURE, type ActionFailure } from '@/features/saved/star-repo';
import { fullNameSchema } from '@/shared/db/user-schema';
import type { MessageKey } from '@/shared/i18n/en';
import { logger } from '@/shared/logger';
import type { QuickSaveFailure } from '@/shared/messaging/protocol-library';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { savedRepoRoute } from '@/shared/navigation/saved-mark';
import { err, ok, type Result } from '@/shared/result';
import { githubRepoOf } from './github-page-repo';

export type { QuickSaveFailure };

const TOKEN_KEYS: ReadonlySet<MessageKey> = new Set([NO_TOKEN.messageKey, 'errors.github.auth']);

/**
 * A name the popup offers (code review M3): the repository of a github.com page under the popup's
 * detection rules (github-page-repo.ts), so GitHub's own pages and `.git` names are refused.
 */
export const quickSaveNameSchema = fullNameSchema.refine(
  (fullName) => githubRepoOf(`https://github.com/${fullName}`)?.fullName === fullName,
);

export function quickSaveFailureOf(failure: ActionFailure): QuickSaveFailure {
  return { kind: TOKEN_KEYS.has(failure.messageKey) ? 'token' : 'other', ...failure };
}

/** The dashboard route of a saved repository: its details, with how it was saved. */
export function savedRouteOf(outcome: SaveByNameOutcome): DashboardRoute {
  return savedRepoRoute(outcome.fullName, outcome.kind === 'saved' ? 'new' : 'exists');
}

/** The name of a thrown error for the log; never its message, which might quote a request. */
function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/** Saves `fullName` in the library; a thrown error (a closed database) is a storage failure. */
export async function quickSaveRepo(
  deps: SaveByNameDeps,
  fullName: string,
): Promise<Result<SaveByNameOutcome, QuickSaveFailure>> {
  const result = await saveRepoByName(deps, fullName).catch((error: unknown) => {
    // Code review L5: an unexpected error is logged by its name, then shown as a storage failure.
    logger.warn('The quick save of a repository failed.', { error: errorName(error) });
    return err(STORAGE_FAILURE);
  });
  return result.success ? ok(result.data) : err(quickSaveFailureOf(result.error));
}
