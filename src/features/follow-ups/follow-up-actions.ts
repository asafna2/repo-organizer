// T5.07, PRD 3.6: the follow-up edits of the dashboard. Each runs on the store and, once it was
// written, refreshes the reminders (the badge and the next alarm), so they follow at once instead
// of at the next 15-minute check, and clears the repository's reminder from the notification
// centre, where it would lead to an item that moved or is gone (review L4). A refused edit writes
// nothing and refreshes nothing. A refresh or a clear that fails is logged and leaves the edit as
// it is: the next check sets the badge again.
import { useMemo } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { FollowUp } from '@/shared/db/types';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { FollowUpError, FollowUpInput, FollowUpStore } from './follow-up-store';
import { useFollowUpServices, type ReminderRefresh } from './follow-up-services';
import { browserNotifications, followUpNotificationId, type NotificationsApi } from './notifier';

export interface FollowUpActions {
  readonly set: (repoId: number, input: FollowUpInput) => Promise<Result<FollowUp, FollowUpError>>;
  readonly snooze: (repoId: number, until: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly complete: (repoId: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly remove: (repoId: number) => Promise<Result<void, FollowUpError>>;
}

export interface FollowUpActionOptions {
  readonly logger?: Logger;
  /** Read at each edit: Chromium has the API only while the permission is granted. */
  readonly notifications?: () => NotificationsApi | undefined;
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

/** Takes a repository's reminder off the notification centre; a failure is logged. */
async function clearReminder(
  notifications: () => NotificationsApi | undefined,
  repoId: number,
  log: Logger,
): Promise<void> {
  try {
    await notifications()?.clear(followUpNotificationId(repoId));
  } catch {
    log.warn('A reminder notification could not be cleared after a change of follow-ups.');
  }
}

/**
 * After follow-ups of `repoIds` were written (one edit, or a bulk change and its undo, Phase 6 UI
 * review M3): refreshes the reminders once and clears each repository's reminder.
 */
export async function afterFollowUpWrite(
  repoIds: readonly number[],
  reminders: ReminderRefresh,
  options: FollowUpActionOptions = {},
): Promise<void> {
  const log = options.logger ?? sharedLogger;
  const notifications = options.notifications ?? browserNotifications;
  await refreshReminders(reminders, log);
  for (const repoId of repoIds) {
    await clearReminder(notifications, repoId, log);
  }
}

export function createFollowUpActions(
  store: FollowUpStore,
  reminders: ReminderRefresh,
  options: FollowUpActionOptions = {},
): FollowUpActions {
  const refreshed = async <T>(repoId: number, edit: Promise<Result<T, FollowUpError>>) => {
    const result = await edit;
    if (result.success) {
      await afterFollowUpWrite([repoId], reminders, options);
    }
    return result;
  };
  return {
    set: (repoId, input) => refreshed(repoId, store.set(repoId, input)),
    snooze: (repoId, until) => refreshed(repoId, store.snooze(repoId, until)),
    complete: (repoId) => refreshed(repoId, store.complete(repoId)),
    remove: (repoId) => refreshed(repoId, store.remove(repoId)),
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
