// Which account's Gist sync ever succeeded in this browser profile (D62; review F5a: it names the
// login, so another account's backup is never promised). It lives in storage.local, which
// survived when Chrome recreated the extension's IndexedDB empty (2026-12-23), so the restore can
// say the backup is safe before it asks GitHub, and the library can point back to it. Not a
// secret: the login only, no gist id, nothing of the data. Deleting the gist forgets it; turning
// the sync off does not, since the gist stays. A failure to read it counts as not set, and one to
// write it never fails the sync that set it.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import { logger as sharedLogger, type Logger } from '@/shared/logger';

export const SYNCED_ONCE_KEY = 'gist.syncedOnce';

/** The part of `browser.storage.local` the marker uses; tests may pass a failing one. */
export interface FlagStorage {
  readonly get: (keys: string[]) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
  readonly remove: (keys: string[]) => Promise<void>;
}

const loginSchema = z.string().min(1).max(100);
const markerSchema = z.strictObject({ login: loginSchema });
/** Only the login of the stored profile (token-schema.ts keeps the whole record). */
const profileSchema = z.object({ login: loginSchema });

interface Logins {
  readonly marker: string | null;
  readonly profile: string | null;
}

async function readLogins(storage: FlagStorage): Promise<Logins> {
  const stored = await storage.get([SYNCED_ONCE_KEY, AUTH_PROFILE_KEY]);
  const marker = markerSchema.safeParse(stored[SYNCED_ONCE_KEY]);
  const profile = profileSchema.safeParse(stored[AUTH_PROFILE_KEY]);
  return {
    marker: marker.success ? marker.data.login : null,
    profile: profile.success ? profile.data.login : null,
  };
}

/** GitHub logins are case-insensitive. */
function sameLogin(a: string | null, b: string | null): boolean {
  return a !== null && b !== null && a.toLowerCase() === b.toLowerCase();
}

/** Whether the marker names the stored profile's account: its backup was made here. */
export async function syncedOnceHere(
  storage: FlagStorage = browser.storage.local,
): Promise<boolean> {
  try {
    const logins = await readLogins(storage);
    return sameLogin(logins.marker, logins.profile);
  } catch {
    return false;
  }
}

/** Names the stored profile's login, unless the marker names it already; nothing without one. */
export async function markSyncedOnce(
  storage: FlagStorage = browser.storage.local,
  log: Logger = sharedLogger,
): Promise<void> {
  try {
    const { marker, profile } = await readLogins(storage);
    if (profile !== null && !sameLogin(marker, profile)) {
      await storage.set({ [SYNCED_ONCE_KEY]: { login: profile } });
    }
  } catch {
    log.warn('The Gist sync marker could not be saved.', { key: SYNCED_ONCE_KEY });
  }
}

/** Forgets the marker: the gist it promised was deleted. */
export async function clearSyncedOnce(
  storage: FlagStorage = browser.storage.local,
  log: Logger = sharedLogger,
): Promise<void> {
  try {
    await storage.remove([SYNCED_ONCE_KEY]);
  } catch {
    log.warn('The Gist sync marker could not be cleared.', { key: SYNCED_ONCE_KEY });
  }
}
