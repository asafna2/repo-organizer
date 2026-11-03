// A modal dialog (T4.17).
import type { ReactElement, ReactNode } from 'react';

export interface DialogProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function Dialog(props: DialogProps): ReactElement {
  throw new Error(`not implemented: ${props.title}`);
}
