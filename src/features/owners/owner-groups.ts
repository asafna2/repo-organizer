// Automatic groups by owner (FR-20, D48, T4.20).
import type { RepoView } from '@/features/search/repo-view';

/** D48: the sidebar shows the 8 largest owners, and the rest under "More". */
export const OWNER_GROUPS_SHOWN = 8;

export interface OwnerGroup {
  readonly login: string;
  readonly count: number;
}

export interface OwnerGroups {
  readonly shown: readonly OwnerGroup[];
  readonly more: readonly OwnerGroup[];
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const ownerGroups: (views: readonly RepoView[], shown?: number) => OwnerGroups =
  notImplemented;
