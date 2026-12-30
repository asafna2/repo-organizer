// The Hebrew catalog: the Hebrew module of every feature (see en.ts), merged.
import { appHe } from './catalog/app.he';
import { githubApiHe } from './catalog/github-api.he';
import { authHe } from './catalog/auth.he';
import { corpusHe } from './catalog/corpus.he';
import { settingsHe } from './catalog/settings.he';
import { dashboardHe } from './catalog/dashboard.he';
import { tagsHe } from './catalog/tags.he';
import { notesHe } from './catalog/notes.he';
import { linksHe } from './catalog/links.he';
import { savedHe } from './catalog/saved.he';
import { exportImportHe } from './catalog/export-import.he';
import { foldersHe } from './catalog/folders.he';
import { ownersHe } from './catalog/owners.he';
import { githubListsHe } from './catalog/github-lists.he';
import { followUpsHe } from './catalog/follow-ups.he';
import { bulkHe } from './catalog/bulk.he';
import { bulkUiHe } from './catalog/bulk-ui.he';
import { injectHe } from './catalog/inject.he';
import { injectUiHe } from './catalog/inject-ui.he';
import { captureUiHe } from './catalog/capture-ui.he';
import { forksHe } from './catalog/forks.he';
import { popupBootHe } from './catalog/popup-boot.he';
import { gistSyncHe } from './catalog/gist-sync.he';
import { gistUiHe } from './catalog/gist-ui.he';
import { restoreHe } from './catalog/restore.he';
import { forkTagsHe } from './catalog/fork-tags.he';
import { lookHe } from './catalog/look.he';
import { tagShareHe } from './catalog/tag-share.he';
import type { Messages } from './en';

export const he: Messages = {
  ...appHe,
  ...githubApiHe,
  ...authHe,
  ...corpusHe,
  ...settingsHe,
  ...dashboardHe,
  ...tagsHe,
  ...notesHe,
  ...linksHe,
  ...savedHe,
  ...exportImportHe,
  ...foldersHe,
  ...ownersHe,
  ...githubListsHe,
  ...followUpsHe,
  ...bulkHe,
  ...bulkUiHe,
  ...injectHe,
  ...injectUiHe,
  ...captureUiHe,
  ...forksHe,
  ...popupBootHe,
  ...gistSyncHe,
  ...gistUiHe,
  ...restoreHe,
  ...forkTagsHe,
  ...lookHe,
  ...tagShareHe,
};
