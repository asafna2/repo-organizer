import type { ReactElement } from 'react';
import type { GitHubClient } from '@/features/github-api/http-client';

export interface SyncStatusProps {
  readonly now: number;
  readonly getClient?: () => Promise<GitHubClient | null>;
}

export function SyncStatus(props: SyncStatusProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
