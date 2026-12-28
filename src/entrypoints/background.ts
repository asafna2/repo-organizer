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
import { createForkHandlers } from '@/features/forks/fork-handlers';
import { gistControl } from '@/features/gist-sync/gist-control';
import { createGistHandlers } from '@/features/gist-sync/gist-handlers';
import { createGistScheduler } from '@/features/gist-sync/gist-scheduler';
import { listenForSaveLinkMenu } from '@/features/links/context-menu';
import { createLinkHandlers } from '@/features/links/link-handlers';
import { createQuickSaveHandlers } from '@/features/links/quick-save-handlers';
import { createNoteVersionStore } from '@/features/notes/note-versions';
import { createImportHandlers } from '@/features/owners/import-handlers';
import { createImportScheduler } from '@/features/owners/import-scheduler';
import { createOwnerHandlers } from '@/features/owners/owner-handlers';
import { createSavedHandlers } from '@/features/saved/saved-handlers';
import { listenForInstallLocale } from '@/features/settings/install-locale';
import { getDb } from '@/shared/db/db';
import { contentAdmission, createContentBudget } from '@/shared/messaging/content-budget';
import { createMessageRouter, listenForMessages } from '@/shared/messaging/router';
import { restrictToTrustedContexts } from '@/shared/storage-access';

// The service worker (PRD 3.1). Listeners are added synchronously on every start, as MV3
// requires, and the worker keeps no long-lived state in memory: the sync checkpoint lives in
// IndexedDB, progress and the lock fallback in storage.local.
export default defineBackground(() => {
  // Security review L1: storage.local for the extension's own pages and worker only, where the
  // browser can; the content script asks the background for everything it needs.
  void restrictToTrustedContexts(browser.storage.local);
  // D8 (2026-12-28): a new install keeps English, an install from before it keeps Hebrew. Added
  // before the other onInstalled listeners: the reminders, the context menu and the github.com
  // panel read the language once the write of the same event settled.
  const installLocale = listenForInstallLocale();
  const locale = installLocale.after(savedLocale());

  // D12 (T7.17): the toolbar icon opens the popup (src/entrypoints/popup, action.default_popup),
  // which saves the tab and opens the dashboard; the background no longer listens for the click.

  // T2.12: the sync alarms, onStartup and onInstalled, and the dashboard's sync messages.
  // T4.10: the dashboard's one-time read import of GitHub Lists.
  const scheduler = createSyncScheduler();
  scheduler.register();
  // T5.05, PRD 3.6: the follow-up reminders. The 15-minute check and the wake-up for the nearest
  // item, the catch-up on onStartup and onInstalled, the due badge and a click on a reminder.
  // T5.07: the notifications speak the interface language saved in the settings.
  registerFollowUpReminders({ notifier: createNotifier({ locale }) });
  // Security review M3: a note kept from before edits on github.com leaves after 14 days.
  void createNoteVersionStore(getDb())
    .prune()
    .catch(() => undefined);
  // T7.18 (FR-17, D40): the save-as-link context menu, created on install and on every start.
  // Security review M2: a pending capture never survives a browser start or an update.
  listenForSaveLinkMenu({ locale });
  listenForCaptureCleanup();
  // T7.23 (FR-19, PRD 3.8): the owner-page import's stars and undo go on after a stopped worker:
  // the import:resume alarm, and onStartup and onInstalled making sure of it.
  const imports = createImportScheduler();
  imports.register();
  // Phase 8 (FR-13, PRD 3.7): Gist sync, only after the user turned it on in the settings: 30
  // seconds after a local edit, every hour and at browser start; off means no alarm and no request.
  const gist = createGistScheduler();
  gist.register();
  listenForMessages(
    createMessageRouter({
      // Security review M3: each github.com tab has a budget of writes, token requests and opens.
      admit: contentAdmission(createContentBudget()),
      handlers: {
        ...createSyncHandlers({ scheduler, repos: createRepoStore(getDb()) }),
        ...createListsHandlers(),
        // Round 3 (the user's item 17): "Check now" for the status of own forks.
        ...createForkHandlers(),
        // Phase 7: the github.com content script (annotations, tags, folders, the injection's
        // context, links and saved state of the page's repository) and the tab capture.
        ...createAnnotationHandlers(),
        ...createInjectHandlers({ locale }),
        ...createLinkHandlers(),
        ...createSavedHandlers(),
        ...createCaptureHandlers(),
        // Try-out 2026-11-12, code review M3 (D58): the popup's quick save, which outlives it.
        ...createQuickSaveHandlers(),
        // FR-19: the repositories of an owner page, for its picker, and the import from it
        // (preview, start, status and undo, T7.23).
        ...createOwnerHandlers(),
        ...createImportHandlers({ imports }),
        // Phase 8: the Gist sync state, enable (the live check), disable, sync now, conflicts.
        ...createGistHandlers({ control: gistControl(gist) }),
      },
    }),
  );
});
