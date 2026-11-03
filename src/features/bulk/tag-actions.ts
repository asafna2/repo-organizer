// Deleting and merging tags through the undo log (T6.06).
import type { TagError } from '@/features/tags/tag-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';
import type { Result } from '@/shared/result';
import type { UndoLogDeps } from './undo-log';

export interface TagActionOutcome {
  readonly entryId: string | null;
  readonly tag?: Tag;
}

export interface TagActions {
  readonly remove: (tagId: string) => Promise<Result<TagActionOutcome, TagError>>;
  readonly merge: (
    sourceId: string,
    targetId: string,
  ) => Promise<Result<TagActionOutcome, TagError>>;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const createTagActions: (db: RepoOrganizerDb, deps?: UndoLogDeps) => TagActions =
  notImplemented;
