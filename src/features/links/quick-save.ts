// Try-out 2026-11-12 (D58): the popup's quick save of the repository of a github.com page. It is
// the sidebar's "Save a repository" (save-by-name.ts: one alias query, then the save and the row)
// with no question about a destination, and its outcome becomes the dashboard route that opens the
// repository's details with the "just saved" mark. A failure is typed: a missing or refused token
// can be fixed in the token settings, anything else is a message (not found, a rate limit with
// its time, the network). Messages are catalog keys, so a token never reaches the screen.
import {
  saveRepoByName,
  type SaveByNameDeps,
  type SaveByNameOutcome,
} from '@/features/saved/save-by-name';
import { NO_TOKEN, STORAGE_FAILURE, type ActionFailure } from '@/features/saved/star-repo';
import type { MessageKey } from '@/shared/i18n/en';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { savedRepoRoute } from '@/shared/navigation/saved-mark';
import { err, ok, type Result } from '@/shared/result';

export type QuickSaveFailure =
  /** No token, or one GitHub refused: the token settings fix it. */
  | { readonly kind: 'token'; readonly failure: ActionFailure }
  | { readonly kind: 'other'; readonly failure: ActionFailure };

const TOKEN_KEYS: ReadonlySet<MessageKey> = new Set([NO_TOKEN.messageKey, 'errors.github.auth']);

export function quickSaveFailureOf(failure: ActionFailure): QuickSaveFailure {
  return { kind: TOKEN_KEYS.has(failure.messageKey) ? 'token' : 'other', failure };
}

/** The dashboard route of a saved repository: its details, with how it was saved. */
export function savedRouteOf(outcome: SaveByNameOutcome): DashboardRoute {
  return savedRepoRoute(outcome.fullName, outcome.kind === 'saved' ? 'new' : 'exists');
}

/** Saves `fullName` in the library; a thrown error (a closed database) is a storage failure. */
export async function quickSaveRepo(
  deps: SaveByNameDeps,
  fullName: string,
): Promise<Result<SaveByNameOutcome, QuickSaveFailure>> {
  const result = await saveRepoByName(deps, fullName).catch(() => err(STORAGE_FAILURE));
  return result.success ? ok(result.data) : err(quickSaveFailureOf(result.error));
}
