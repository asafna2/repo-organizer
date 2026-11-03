// Phase 6 UI review H1: the runs on GitHub of the dashboard page, hosted once (placeholder).
import type { ReactElement, ReactNode } from 'react';
import type { GitHubAccess } from '@/features/dashboard-ui/library-services';
import type { RepoOrganizerDb } from '@/shared/db/db';

export interface BulkRunProviderProps {
  readonly db?: RepoOrganizerDb;
  readonly canWriteStars: boolean;
  readonly github?: GitHubAccess;
  readonly children: ReactNode;
}

export function BulkRunProvider(props: BulkRunProviderProps): ReactElement {
  return <>{props.children}</>;
}
