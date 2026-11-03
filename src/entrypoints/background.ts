import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { createRepoStore } from '@/features/corpus/repo-store';
import { createSyncHandlers } from '@/features/corpus/sync-handlers';
import { createSyncScheduler } from '@/features/corpus/sync-scheduler';
import { createNotifier } from '@/features/follow-ups/notifier';
import { savedLocale } from '@/features/follow-ups/reminder-locale';
import { registerFollowUpReminders } from '@/features/follow-ups/reminder-scheduler';
import { createListsHandlers } from '@/features/github-lists/lists-handlers';
import { createAnnotationHandlers } from '@/features/inject/annotation-handlers';
import { createInjectHandlers } from '@/features/inject/inject-handlers';
import { createCaptureHandlers, listenForCaptureCleanup } from '@/features/links/capture';
import { listenForSaveLinkMenu } from '@/features/links/context-menu';
import { createLinkHandlers } from '@/features/links/link-handlers';
import { createNoteVersionStore } from '@/features/notes/note-versions';
import { createImportHandlers } from '@/features/owners/import-handlers';
import { createImportScheduler } from '@/features/owners/import-scheduler';
import { createOwnerHandlers } from '@/features/owners/owner-handlers';
import { createSavedHandlers } from '@/features/saved/saved-handlers';
import { getDb } from '@/shared/db/db';
import { contentAdmission, createContentBudget } from '@/shared/messaging/content-budget';
import { createMessageRouter, listenForMessages } from '@/shared/messaging/router';
import { restrictToTrustedContexts } from '@/shared/storage-access';
import { openDashboard } from '@/shared/navigation/open-dashboard';

// The service worker (PRD 3.1). Listeners are added synchronously on every start, as MV3
// requires, and the worker keeps no long-lived state in memory: the sync checkpoint lives in
// IndexedDB, progress and the lock fallback in storage.local.
export default defineBackground(() => {
  // Security review L1: storage.local for the extension's own pages and worker only, where the
  // browser can; the content script asks the background for everything it needs.
  void restrictToTrustedContexts(browser.storage.local);

  // D11, D12: until the popup of P7's UI half arrives, a click on the toolbar icon opens the
  // dashboard tab, or brings it to the front when it is already open. The popup (T7.17) removes
  // this listener: with action.default_popup set, onClicked no longer fires.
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
  // Security review M3: a note kept from before edits on github.com leaves after 14 days.
  void createNoteVersionStore(getDb())
    .prune()
    .catch(() => undefined);
  // T7.18 (FR-17, D40): the save-as-link context menu, created on install and on every start.
  // Security review M2: a pending capture never survives a browser start or an update.
  listenForSaveLinkMenu();
  listenForCaptureCleanup();
  // T7.23 (FR-19, PRD 3.8): the owner-page import's stars and undo go on after a stopped worker:
  // the import:resume alarm, and onStartup and onInstalled making sure of it.
  const imports = createImportScheduler();
  imports.register();
  listenForMessages(
    createMessageRouter({
      // Security review M3: each github.com tab has a budget of writes, token requests and opens.
      admit: contentAdmission(createContentBudget()),
      handlers: {
        ...createSyncHandlers({ scheduler, repos: createRepoStore(getDb()) }),
        ...createListsHandlers(),
        // Phase 7: the github.com content script (annotations, tags, folders, the injection's
        // context, links and saved state of the page's repository) and the tab capture.
        ...createAnnotationHandlers(),
        ...createInjectHandlers(),
        ...createLinkHandlers(),
        ...createSavedHandlers(),
        ...createCaptureHandlers(),
        // FR-19: the repositories of an owner page, for its picker, and the import from it
        // (preview, start, status and undo, T7.23).
        ...createOwnerHandlers(),
        ...createImportHandlers({ imports }),
      },
    }),
  );
});
