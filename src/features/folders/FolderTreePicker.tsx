// T4.15, FR-18: the folder picker as a multi-select tree.
import type { ReactElement } from 'react';

export interface FolderTreePickerProps {
  /** The accessible name of the tree. */
  readonly label: string;
  /** The folders the repository is in. */
  readonly checked: readonly string[];
  readonly onToggle: (id: string, checked: boolean) => void;
}

export function FolderTreePicker(props: FolderTreePickerProps): ReactElement {
  throw new Error(`not implemented: ${props.label}`);
}
