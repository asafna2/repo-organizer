// T5.07: the follow-up edits of the dashboard (stub until the implementation).
import type { FollowUp } from '@/shared/db/types';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { FollowUpError, FollowUpInput, FollowUpStore } from './follow-up-store';
import type { ReminderRefresh } from './follow-up-services';

export interface FollowUpActions {
  readonly set: (repoId: number, input: FollowUpInput) => Promise<Result<FollowUp, FollowUpError>>;
  readonly snooze: (repoId: number, until: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly complete: (repoId: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly remove: (repoId: number) => Promise<Result<void, FollowUpError>>;
}

export function createFollowUpActions(
  store: FollowUpStore,
  reminders: ReminderRefresh,
  log: Logger = sharedLogger,
): FollowUpActions {
  throw new Error(`not implemented: ${typeof store} ${typeof reminders} ${typeof log}`);
}
