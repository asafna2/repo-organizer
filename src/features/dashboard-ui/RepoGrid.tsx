import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import type { ListMode } from '@/features/settings/settings-schema';

export interface RepoGridProps {
  readonly repos: readonly RepoView[];
  readonly mode: ListMode;
  readonly currentId: number | null;
  readonly onOpen: (id: number) => void;
  readonly now: number;
}

export function RepoGrid(props: RepoGridProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
