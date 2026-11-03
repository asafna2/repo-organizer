import type { ReactElement } from 'react';

export type EmptyKind = 'loading' | 'none' | 'no-results';

export interface EmptyStateProps {
  readonly kind: EmptyKind;
  readonly onClear: () => void;
}

export function EmptyState(props: EmptyStateProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
