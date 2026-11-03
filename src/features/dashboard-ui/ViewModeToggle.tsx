import type { ReactElement } from 'react';
import type { ListMode } from '@/features/settings/settings-schema';

export interface ViewModeToggleProps {
  readonly mode: ListMode;
  readonly onChange: (mode: ListMode) => void;
}

export function ViewModeToggle(props: ViewModeToggleProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
