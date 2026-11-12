// D59: the folders and tags of the repository in the panel's head (stub until the head is built).
import type { ReactElement } from 'react';
import type { LibraryState } from '@/shared/messaging/protocol-inject';

/** Whether the folders and tags show in the head at once; false would show them in the details. */
export const SHOW_SUMMARY_INLINE = true;
/** At most this many folders and tags show in the head; the rest count in "+N". */
export const INLINE_ITEMS_MAX = 0;

export function RepoHeadSummary(props: { readonly state: LibraryState }): ReactElement | null {
  return props.state.inLibrary ? null : null;
}
