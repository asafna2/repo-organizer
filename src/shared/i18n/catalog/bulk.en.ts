// Bulk actions, the undo log and unstar (Phase 6, FR-10, T6.04-T6.07, T6.13). A plan or undo
// error carries `errors.bulk.*`; the preview names each plan warning with `bulk.warning.*`.
import type { MessageCatalog } from '../types';

export const bulkEn = {
  'errors.bulk.empty': 'Select at least one repository first.',
  'errors.bulk.noStarPermission':
    'This token cannot unstar repositories. Unstarring needs the Starring permission with read and write access.',
  'errors.bulk.unstarFailed': 'GitHub could not unstar this repository (HTTP {status}).',
  'errors.bulk.restarFailed': 'GitHub could not star this repository again (HTTP {status}).',
  'errors.bulk.undoGone':
    'This action can no longer be undone: it is more than 7 days old, or it was undone already.',
  'errors.bulk.needsGitHub':
    'This action changes your stars on GitHub, so it runs through GitHub, in the budget every GitHub write of the extension shares: one a second, 60 a minute and 450 an hour.',
  'bulk.warning.createsTag': {
    one: 'A new tag will be created.',
    other: '{count} new tags will be created.',
  },
  'bulk.warning.turnsGone': {
    one: '1 repository will leave your library. Its tags, notes and links stay.',
    other: '{count} repositories will leave your library. Their tags, notes and links stay.',
  },
  'bulk.warning.keepsSaved': {
    one: '1 repository will stay saved in the extension.',
    other: '{count} repositories will stay saved in the extension.',
  },
  'bulk.warning.unstarMayLeaveLists':
    'Unstarring may also take these repositories out of your GitHub Lists.',
  'bulk.warning.unstarResetsStarDate':
    'Undo stars them again, but GitHub then shows the day of the undo as their star date.',
  // Phase 6 logic review fixes: one unstar run at a time, writes whose outcome is not known, and
  // repositories GitHub cannot reach under their name.
  'errors.bulk.busy':
    'Stars are already being changed in another window. Try again when that is done.',
  'errors.bulk.outcomeUnknown':
    'GitHub could not be reached, so it is not known whether this change went through. The next sync will show it.',
  'errors.bulk.repoMoved':
    'GitHub could not find this repository under its name. It may have been renamed or moved.',
} as const satisfies MessageCatalog;
