// Phase 6 UI review M2: records what a run changed on GitHub but could not record here; placeholder.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import type { UndoLogDeps } from './undo-log';
import type { StarRunMode, StarRunResult } from './use-star-run';

export interface RecordContext {
  readonly mode: StarRunMode;
  /** The entry of an undo; an unstar's comes from its report. */
  readonly entryId: string | null;
  readonly keepSaved: boolean;
  readonly names: ReadonlyMap<number, string>;
}

export interface Recorded {
  readonly result: StarRunResult;
  /** Why a repository could not be recorded now; null when every one was. */
  readonly error: MessageKey | null;
}

export function recordUnrecorded(
  _db: RepoOrganizerDb,
  _deps: UndoLogDeps,
  _context: RecordContext,
  result: StarRunResult,
): Promise<Recorded> {
  return Promise.resolve({ result, error: null });
}
