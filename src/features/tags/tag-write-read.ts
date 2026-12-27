// Round 29: the library reads the user data at most once a second (read-rhythm.ts), and a read that
// started before a write can still land after it. A write from the head of a tag's view waits for
// a read that has it: one without the tag the view was on (a merge, or a rename onto a deleted
// tag's name, which moves the repositories to that tag's record and deletes the first one), or
// one with the stamp a rename gave the tag, or a later one.
import type { Tag } from '@/shared/db/types';
import { compareSyncMeta } from '@/shared/sync-meta/sync-meta';

/** A write made on the view of a tag. */
export interface TagWrite {
  /** The tag of the view the write was made on. */
  readonly from: string;
  /** The tag it gave: the tag renamed, the deleted record it revived, or the tag merged into. */
  readonly to: Tag;
}

/** Whether a read of the vocabulary (the live tags) has the write. */
export function hasWrite(vocabulary: readonly Tag[], write: TagWrite): boolean {
  const left = vocabulary.find((tag) => tag.id === write.from);
  if (left === undefined) {
    return true;
  }
  return write.to.id === write.from && compareSyncMeta(left, write.to) >= 0;
}
