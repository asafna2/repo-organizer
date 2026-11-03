// T5.07, PRD 3.6: the follow-up edits of the dashboard. Each runs on the store and, once it was
// written, refreshes the reminders (the badge and the next alarm), so they follow at once instead
// of at the next 15-minute check. A refused edit writes nothing and refreshes nothing. A refresh
// that fails is logged and leaves the edit as it is: the next check sets the badge again.
import { useMemo } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { FollowUp } from '@/shared/db/types';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { FollowUpError, FollowUpInput, FollowUpStore } from './follow-up-store';
import { useFollowUpServices, type ReminderRefresh } from './follow-up-services';

export interface FollowUpActions {
  readonly set: (repoId: number, input: FollowUpInput) => Promise<Result<FollowUp, FollowUpError>>;
  readonly snooze: (repoId: number, until: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly complete: (repoId: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly remove: (repoId: number) => Promise<Result<void, FollowUpError>>;
}

/** Refreshes the reminders after a write; a failure is logged, never thrown. */
export async function refreshReminders(
  reminders: ReminderRefresh,
  log: Logger = sharedLogger,
): Promise<void> {
  try {
    await reminders.refresh();
  } catch {
    log.warn('The reminders could not be refreshed after a change of follow-ups.');
  }
}

export function createFollowUpActions(
  store: FollowUpStore,
  reminders: ReminderRefresh,
  log: Logger = sharedLogger,
): FollowUpActions {
  const refreshed = async <T>(edit: Promise<Result<T, FollowUpError>>) => {
    const result = await edit;
    if (result.success) {
      await refreshReminders(reminders, log);
    }
    return result;
  };
  return {
    set: (repoId, input) => refreshed(store.set(repoId, input)),
    snooze: (repoId, until) => refreshed(store.snooze(repoId, until)),
    complete: (repoId) => refreshed(store.complete(repoId)),
    remove: (repoId) => refreshed(store.remove(repoId)),
  };
}

/** The edits with the page's follow-up store and reminders. */
export function useFollowUpActions(): FollowUpActions {
  const { stores } = useLibraryServices();
  const { reminders } = useFollowUpServices();
  return useMemo(
    () => createFollowUpActions(stores.followUps, reminders),
    [stores.followUps, reminders],
  );
}
