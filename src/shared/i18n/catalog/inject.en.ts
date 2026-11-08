// Injections on github.com (Phase 7): the errors of the content script's requests. A github.com
// page deletes nothing itself and has a budget of changes (security review M1-M3).
import type { MessageCatalog } from '../types';

export const injectEn = {
  'errors.inject.otherPage': 'This request is not for the repository on this page.',
  'errors.inject.notInLibrary': 'This repository is not in your library yet. Save it first.',
  'errors.inject.useDashboard': 'To delete this, open the repository in the dashboard.',
  'errors.inject.busy':
    'Too many changes from github.com in one minute. Wait a moment, or make them in the dashboard.',
  'errors.inject.hiddenHost':
    "Repo Organizer can't do this here: this page changes how Repo Organizer is shown. Use the dashboard instead.",
} as const satisfies MessageCatalog;
