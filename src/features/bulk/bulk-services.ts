// What the bulk actions need from the library page (T6.08): the database with the page's one
// SyncMetaSource (user-stores.ts), so the stamps of an apply and of the stores keep increasing
// together; the vocabulary of the plan (the live tags, the live folders of the page's tree,
// whether the token may star, `auth.profile.canWriteStars`); and the write client of the stored
// token for an unstar and its undo (T7.23), with the wait for a slot of the write bucket.
import { useMemo } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { uiSyncMeta } from '@/features/dashboard-ui/user-stores';
import { useFolderInfo } from '@/features/folders/folder-context';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Result } from '@/shared/result';
import { planBulk } from './bulk-plan';
import type { BulkAction, BulkPlan, PlanContext, PlanError, PlanTarget } from './bulk-types';
import type { UndoLogDeps } from './undo-log';

export interface BulkServices {
  readonly db: RepoOrganizerDb;
  readonly deps: UndoLogDeps;
  readonly context: PlanContext;
  readonly client: () => Promise<GitHubClient | null>;
  /** The wait for a slot of the write bucket; the runner's real timer when undefined. */
  readonly wait: ((ms: number) => Promise<void>) | undefined;
}

export function useBulkServices(): BulkServices {
  const { stores, vocabulary, canWriteStars, github } = useLibraryServices();
  const { tree } = useFolderInfo();
  const { db } = stores;
  return useMemo(
    () => ({
      db,
      deps: { meta: uiSyncMeta(db) },
      context: {
        tags: vocabulary,
        folders: [...tree.byId.values()].map((node) => node.folder),
        canWriteStars,
      },
      client: github.write,
      wait: github.wait,
    }),
    [db, vocabulary, tree, canWriteStars, github.write, github.wait],
  );
}

/** Plans an action over the selected repositories with the page's vocabulary. */
export function usePlanner(
  targets: readonly PlanTarget[],
): (action: BulkAction) => Result<BulkPlan, PlanError> {
  const { context } = useBulkServices();
  return (action) => planBulk(action, targets, context);
}
