// Phase 8 (FR-13, PRD 3.7, Gate G7 conservative branch): the messages of Gist sync that the
// background returns. Every failure keeps local data as it was; the ones marked "sync is off"
// turn the sync off until the user turns it on again. The screens (T8.09) come later.
import type { MessageCatalog } from '../types';

export const gistSyncEn = {
  'errors.gist.permission':
    'The token cannot use Gists. Give it the account permission "Gists: Read and write", then turn Gist sync on again. Sync is off.',
  'errors.gist.tokenRefused':
    'GitHub no longer accepts the token. Once the token is renewed, sync goes on by itself. Nothing was changed on this device.',
  'errors.gist.deleted':
    'The sync gist is no longer on GitHub. Sync is off; turning it on again makes a new one.',
  'errors.gist.public':
    'The gist found is public, and sync uses only a secret gist. Sync is off; nothing was written.',
  'errors.gist.notSyncData':
    'The gist does not hold Repo Organizer sync data. Sync is off; nothing was written.',
  'errors.gist.futureVersion':
    'A newer version of the extension wrote the gist. Update the extension here; nothing was written.',
  'errors.gist.malformed': 'The gist data is damaged. Nothing was changed on this device.',
  'errors.gist.incomplete': 'Part of the gist data is missing. Nothing was changed on this device.',
  'errors.gist.tooLarge': 'The data is too large for the sync gist. Nothing was written.',
  'errors.gist.invalidData': 'Some data on this device failed its check. Nothing was sent.',
  'errors.gist.verifyFailed':
    'The gist could not be read back as it was written. Sync is off; try turning it on again.',
  'errors.gist.race': 'Another device kept writing the gist. The next sync tries again.',
  'errors.gist.storage': 'The database could not be written. Nothing was changed on this device.',
  'errors.gist.off': 'Gist sync is off.',
  'errors.gist.busy': 'A Gist sync is already running.',
  'errors.gist.conflictNotFound': 'This conflict copy is no longer here.',
  'errors.gist.fileCut':
    'GitHub sent part of the gist data cut short, so it could not be read. Nothing was changed on this device.',
  'errors.gist.massDelete':
    'This sync would delete many of your items on this device. Nothing was changed: open the dashboard and confirm to let it run once.',
  'errors.gist.unexpected':
    'Gist sync stopped on an unexpected error. Nothing was changed on this device.',
  'errors.gist.noGist': 'There is no sync gist to delete.',
  'errors.gist.nothingToConfirm': 'No sync is waiting for a confirmation.',
  'errors.gist.confirmChanged':
    'What this sync would delete has changed since you confirmed. Nothing was changed: check the new numbers and confirm again.',
  'errors.gist.restoreFailed':
    'The backup could not be restored. Nothing was changed on this device.',
  'errors.gist.backupNotFound': 'This backup is no longer here.',
  'gist.restore.notice':
    'Restoring turns Gist sync off and first keeps your current data in a backup. Items in the backup go back to how they were in it, even if another device changed them since. Items that are not in the backup and were added or last changed on this device are deleted, unless another device put something inside them. What other devices added since stays. When you turn sync on again, this reaches your other devices. A device whose clock is behind may undo part of the restore.',
  'gist.warning.secretNotPrivate':
    'A secret gist is not private: anyone who has its address can read it. That includes your notes, tag names, folder names and descriptions, and your links with their titles, including share links that anyone with the link can open. GitHub also keeps every earlier version of the gist until you delete it. Names of private repositories, links to them and private GitHub Lists are left out by every device that knows the repository is private. A link added on a device that does not know it yet is written once, until a device that knows syncs.',
  'gist.notice.clamped': {
    one: '1 item in the gist had a date far in the future; it was set to now.',
    other: '{count} items in the gist had a date far in the future; they were set to now.',
  },
  'gist.notice.duplicates': {
    one: 'Another sync gist was found on your account; this device syncs with the oldest.',
    other:
      '{count} other sync gists were found on your account; this device syncs with the oldest.',
  },
  'gist.notice.treeRepaired': {
    one: 'Sync fixed 1 folder whose place no longer fit the tree.',
    other: 'Sync fixed {count} folders whose place no longer fit the tree.',
  },
  'gist.notice.sizeNear': 'The sync data is near the size the gist allows.',
  'gist.notice.notesUnwritable': {
    one: 'The note of 1 repository waits: the gist holds a version of it this extension cannot write back. Its text stays on this device. Deleting the sync gist and turning sync on again clears it.',
    other:
      'The notes of {count} repositories wait: the gist holds versions of them this extension cannot write back. Their texts stay on this device. Deleting the sync gist and turning sync on again clears it.',
  },
  'gist.notice.notesWaiting': {
    one: 'The note of 1 repository waits: it has too many conflict copies. Resolve some copies and it syncs again.',
    other:
      'The notes of {count} repositories wait: they have too many conflict copies. Resolve some copies and they sync again.',
  },
} as const satisfies MessageCatalog;
