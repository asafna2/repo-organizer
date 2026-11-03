// T3.19, FR-17: how many links a repository has, on its card and its row.
import type { ReactElement } from 'react';

export interface LinkCountChipProps {
  readonly count: number;
}

export function LinkCountChip(props: LinkCountChipProps): ReactElement | null {
  throw new Error(`not implemented: ${typeof props}`);
}
