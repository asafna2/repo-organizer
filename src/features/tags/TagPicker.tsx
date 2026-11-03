// T3.09: the tags of one repository, with a combobox that adds a tag or creates it while typing.
import type { ReactElement } from 'react';
import type { Tag } from '@/shared/db/types';
import type { RepoTagStore } from './repo-tag-store';
import type { TagStore } from './tag-store';

export interface TagPickerProps {
  readonly repoId: number;
  /** The repository's live tags. */
  readonly current: readonly Tag[];
  /** Every live tag. */
  readonly vocabulary: readonly Tag[];
  readonly tagStore: Pick<TagStore, 'ensure'>;
  readonly repoTagStore: Pick<RepoTagStore, 'add' | 'remove'>;
}

export function TagPicker(props: TagPickerProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
