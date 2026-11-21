// The corpus sync (T2.10, T2.12): its status, the API budget and its errors.
import type { MessageCatalog } from '../types';

export const corpusEn = {
  'errors.sync.storage':
    'The repositories could not be saved in this browser. Sync tries again later; nothing was lost.',
  'errors.sync.noToken': 'Connect a GitHub token first, then sync.',
  'sync.label': 'Sync status',
  'sync.never': 'Not synced yet',
  'sync.starting': 'Starting the sync…',
  'sync.running.starred': {
    one: 'Syncing stars: 1 repository so far',
    other: 'Syncing stars: {count} repositories so far',
  },
  'sync.running.owned': {
    one: 'Reading your repositories. Read so far: 1',
    other: 'Reading your repositories. Read so far: {count}',
  },
  'sync.done': 'Synced {when}',
  'sync.retry': 'Tries again {when}',
  'sync.now': 'Sync now',
  'sync.cancel': 'Stop the sync',
  'budget.free': 'API budget: {percent}% free',
  'errors.sync.slowDown':
    'GitHub asked to slow down several times. Sync waits for the next scheduled run.',
  'sync.announce.running': 'Syncing your repositories…',
  'sync.announce.ended': 'The sync ended.',
} as const satisfies MessageCatalog;
