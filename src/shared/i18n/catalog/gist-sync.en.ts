// Phase 8 (FR-13, PRD 3.7, Gate G7 conservative branch): the messages of Gist sync that the
// background returns. Every failure keeps local data as it was; the ones marked "sync is off"
// turn the sync off until the user turns it on again. The screens (T8.09) come later.
import type { MessageCatalog } from '../types';

export const gistSyncEn = {
  'errors.gist.permission':
    'The token cannot use Gists. Give it the account permission "Gists: Read and write", then turn Gist sync on again. Sync is off.',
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
  'gist.warning.secretNotPrivate':
    'A secret gist is not private: anyone who has its address can read it, with your tags, notes, folders and links, including share links that anyone with the link can open. Names of private repositories are never written to it.',
  'gist.notice.treeRepaired': {
    one: 'Sync fixed 1 folder whose place no longer fit the tree.',
    other: 'Sync fixed {count} folders whose place no longer fit the tree.',
  },
  'gist.notice.sizeNear': 'The sync data is near the size the gist allows.',
} as const satisfies MessageCatalog;
