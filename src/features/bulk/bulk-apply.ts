// The bulk apply (FR-10, T6.05).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { BulkPlan, PlanError } from './bulk-types';
import type { UndoLogDeps } from './undo-log';

export interface BulkApplyOutcome {
  readonly entryId: string | null;
  readonly changed: number;
}

export type BulkApplyError =
  PlanError | { readonly code: 'needs-github'; readonly messageKey: MessageKey } | UserStoreError;

function notImplemented(): never {
  throw new Error('not implemented');
}

export const applyBulkPlan: (
  db: RepoOrganizerDb,
  plan: BulkPlan,
  deps?: UndoLogDeps,
) => Promise<Result<BulkApplyOutcome, BulkApplyError>> = notImplemented;
