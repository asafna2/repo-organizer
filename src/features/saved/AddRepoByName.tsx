// T3.26, FR-19: save a repository in the extension by `owner/name` or its GitHub link.
import type { ReactElement } from 'react';

export interface AddRepoByNameProps {
  /** Opens the details of a repository that was saved or is already in the library. */
  readonly onShow: (repoId: number) => void;
}

export function AddRepoByName(props: AddRepoByNameProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
