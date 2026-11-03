// T3.18, FR-17: the links of one repository in the details pane.
import type { ReactElement } from 'react';
import type { LinkStore } from './link-store';

export interface LinksSectionProps {
  readonly repoId: number;
  readonly store: LinkStore;
}

export function LinksSection(props: LinksSectionProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
