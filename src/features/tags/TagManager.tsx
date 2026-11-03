// T3.09: every tag with its number of repositories: rename (with a merge on a name clash), color
// and delete.
import type { ReactElement } from 'react';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { TagStore } from './tag-store';

export interface TagManagerProps {
  readonly db?: RepoOrganizerDb;
  readonly tagStore?: TagStore;
}

export function TagManager(props: TagManagerProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
