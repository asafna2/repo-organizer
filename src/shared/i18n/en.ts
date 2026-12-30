// The English catalog is the source of truth for message keys: every other catalog must have
// exactly these keys (see `Messages`). Wording follows the design canvas (Main.dc.html).
// The messages live in one module per feature (Phase 5 review L9): catalog/<feature>.en.ts, typed
// `as const satisfies MessageCatalog`, and catalog/<feature>.he.ts, typed
// `CatalogShape<typeof <feature>En>`. A new feature adds that pair and one spread line here and
// in he.ts. No key may be in two modules: catalog-modules.test.ts counts them.
import { appEn } from './catalog/app.en';
import { githubApiEn } from './catalog/github-api.en';
import { authEn } from './catalog/auth.en';
import { corpusEn } from './catalog/corpus.en';
import { settingsEn } from './catalog/settings.en';
import { dashboardEn } from './catalog/dashboard.en';
import { tagsEn } from './catalog/tags.en';
import { notesEn } from './catalog/notes.en';
import { linksEn } from './catalog/links.en';
import { savedEn } from './catalog/saved.en';
import { exportImportEn } from './catalog/export-import.en';
import { foldersEn } from './catalog/folders.en';
import { ownersEn } from './catalog/owners.en';
import { githubListsEn } from './catalog/github-lists.en';
import { followUpsEn } from './catalog/follow-ups.en';
import { bulkEn } from './catalog/bulk.en';
import { bulkUiEn } from './catalog/bulk-ui.en';
import { injectEn } from './catalog/inject.en';
import { injectUiEn } from './catalog/inject-ui.en';
import { captureUiEn } from './catalog/capture-ui.en';
import { forksEn } from './catalog/forks.en';
import { popupBootEn } from './catalog/popup-boot.en';
import { gistSyncEn } from './catalog/gist-sync.en';
import { gistUiEn } from './catalog/gist-ui.en';
import { restoreEn } from './catalog/restore.en';
import { forkTagsEn } from './catalog/fork-tags.en';
import { lookEn } from './catalog/look.en';
import { tagShareEn } from './catalog/tag-share.en';
import type { CatalogShape, MessageCatalog } from './types';

export const en = {
  ...appEn,
  ...githubApiEn,
  ...authEn,
  ...corpusEn,
  ...settingsEn,
  ...dashboardEn,
  ...tagsEn,
  ...notesEn,
  ...linksEn,
  ...savedEn,
  ...exportImportEn,
  ...foldersEn,
  ...ownersEn,
  ...githubListsEn,
  ...followUpsEn,
  ...bulkEn,
  ...bulkUiEn,
  ...injectEn,
  ...injectUiEn,
  ...captureUiEn,
  ...forksEn,
  ...popupBootEn,
  ...gistSyncEn,
  ...gistUiEn,
  ...restoreEn,
  ...forkTagsEn,
  ...lookEn,
  ...tagShareEn,
} as const satisfies MessageCatalog;

export type MessageKey = keyof typeof en;

/** The type every catalog satisfies: a missing or extra key is a compile error. */
export type Messages = CatalogShape<typeof en>;
