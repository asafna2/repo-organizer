import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { createRepoStore } from '@/features/corpus/repo-store';
import { createSyncHandlers } from '@/features/corpus/sync-handlers';
import { createSyncScheduler } from '@/features/corpus/sync-scheduler';
import { createNotifier } from '@/features/follow-ups/notifier';
import { savedLocale } from '@/features/follow-ups/reminder-locale';
import { registerFollowUpReminders } from '@/features/follow-ups/reminder-scheduler';
import { createListsHandlers } from '@/features/github-lists/lists-handlers';
import { getDb } from '@/shared/db/db';
import { createMessageRouter, listenForMessages } from '@/shared/messaging/router';
import { openDashboard } from '@/shared/navigation/open-dashboard';

// The service worker (PRD 3.1). Listeners are added synchronously on every start, as MV3
// requires, and the worker keeps no long-lived state in memory: the sync checkpoint lives in
// IndexedDB, progress and the lock fallback in storage.local.
export default defineBackground(() => {
  // D11, D12: until the popup arrives in P7, a click on the toolbar icon opens the dashboard tab,
  // or brings it to the front when it is already open.
  browser.action.onClicked.addListener(() => {
    void openDashboard();
  });

  // T2.12: the sync alarms, onStartup and onInstalled, and the dashboard's sync messages.
  // T4.10: the dashboard's one-time read import of GitHub Lists.
  const scheduler = createSyncScheduler();
  scheduler.register();
  // T5.05, PRD 3.6: the follow-up reminders. The 15-minute check and the wake-up for the nearest
  // item, the catch-up on onStartup and onInstalled, the due badge and a click on a reminder.
  // T5.07: the notifications speak the interface language saved in the settings.
  registerFollowUpReminders({ notifier: createNotifier({ locale: savedLocale() }) });
  listenForMessages(
    createMessageRouter({
      handlers: {
        ...createSyncHandlers({ scheduler, repos: createRepoStore(getDb()) }),
        ...createListsHandlers(),
      },
    }),
  );
});
