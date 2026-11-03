// The note from before edits on github.com, in the details pane (security review M3). Specified in
// NoteRestore.test.tsx.
import type { ReactElement } from 'react';
import type { RepoOrganizerDb } from '@/shared/db/db';

export interface NoteRestoreProps {
  readonly repoId: number;
  readonly db: RepoOrganizerDb;
}

export function NoteRestore(props: NoteRestoreProps): ReactElement | null {
  return props.repoId < 0 ? <p /> : null;
}
