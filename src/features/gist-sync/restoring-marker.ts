// D62, review round 2 M1: a restore that stopped halfway. The restore's first sync saves the
// gist's records on this device before it writes to GitHub, so a write that fails (a server
// error, a dropped connection, three races, a 403) turns the sync off with those records kept,
// and the device no longer looks empty. Before the restore joins its gist it names that gist
// here, in storage.local beside the synced-once marker. While the sync is off, "Restore
// everything" may then run again over those records for that same gist, and the restore screens
// and the library treat the device as empty, so they lead back to it. A restore or an enable that
// synced, and a deletion of the gist, forget it. The id stays in the extension's own storage, as
// the state row's does. A failure to read it counts as no marker; one to write or clear it never
// fails what set or cleared it.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { gistIdSchema } from '@/features/github-api/gist-api';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import type { FlagStorage } from './synced-once';

export const RESTORING_KEY = 'gist.restoring';

const markerSchema = z.strictObject({ gistId: gistIdSchema });

/** The gist a restore that has not finished took in; null when there is none. */
export async function readRestoring(
  storage: FlagStorage = browser.storage.local,
): Promise<string | null> {
  try {
    const stored = await storage.get([RESTORING_KEY]);
    const marker = markerSchema.safeParse(stored[RESTORING_KEY]);
    return marker.success ? marker.data.gistId : null;
  } catch {
    return null;
  }
}

/** Whether a restore that has not finished left its records here; the pages ask only this. */
export async function restoringHere(
  storage: FlagStorage = browser.storage.local,
): Promise<boolean> {
  return (await readRestoring(storage)) !== null;
}

export async function markRestoring(
  gistId: string,
  storage: FlagStorage = browser.storage.local,
  log: Logger = sharedLogger,
): Promise<void> {
  try {
    await storage.set({ [RESTORING_KEY]: { gistId } });
  } catch {
    log.warn('The restore marker could not be saved.', { key: RESTORING_KEY });
  }
}

export async function clearRestoring(
  storage: FlagStorage = browser.storage.local,
  log: Logger = sharedLogger,
): Promise<void> {
  try {
    await storage.remove([RESTORING_KEY]);
  } catch {
    log.warn('The restore marker could not be cleared.', { key: RESTORING_KEY });
  }
}
