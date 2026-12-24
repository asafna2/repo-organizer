// Whether a Gist sync of this browser profile ever succeeded (D62). It lives in storage.local,
// which survived when Chrome recreated the extension's IndexedDB empty (2026-12-23), so the
// restore screen can say the backup is safe before it asks GitHub. A flag, not a secret: no gist
// id, nothing of the data. A failure to read it counts as not set, and one to write it never
// fails the sync that set it.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { logger as sharedLogger, type Logger } from '@/shared/logger';

export const SYNCED_ONCE_KEY = 'gist.syncedOnce';

/** The part of `browser.storage.local` the marker uses; tests may pass a failing one. */
export interface FlagStorage {
  readonly get: (keys: string[]) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

const markerSchema = z.literal(true);

export async function readSyncedOnce(
  storage: FlagStorage = browser.storage.local,
): Promise<boolean> {
  try {
    const stored = await storage.get([SYNCED_ONCE_KEY]);
    return markerSchema.safeParse(stored[SYNCED_ONCE_KEY]).success;
  } catch {
    return false;
  }
}

/** Sets the marker unless it is set already. */
export async function markSyncedOnce(
  storage: FlagStorage = browser.storage.local,
  log: Logger = sharedLogger,
): Promise<void> {
  try {
    const stored = await storage.get([SYNCED_ONCE_KEY]);
    if (!markerSchema.safeParse(stored[SYNCED_ONCE_KEY]).success) {
      await storage.set({ [SYNCED_ONCE_KEY]: true });
    }
  } catch {
    log.warn('The Gist sync marker could not be saved.', { key: SYNCED_ONCE_KEY });
  }
}
