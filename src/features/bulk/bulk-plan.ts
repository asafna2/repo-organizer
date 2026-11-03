// The bulk plan (FR-10, T6.04).
import type { Result } from '@/shared/result';
import type { BulkAction, BulkPlan, PlanContext, PlanError, PlanTarget } from './bulk-types';

function notImplemented(): never {
  throw new Error('not implemented');
}

export const planBulk: (
  action: BulkAction,
  targets: readonly PlanTarget[],
  context: PlanContext,
) => Result<BulkPlan, PlanError> = notImplemented;
