// The GitHub account a sync state belongs to (review L9). The scheduler calls this under the sync
// lock before every run: when the verified profile (`auth.profile`) names another login than the
// one the state was built for, both sources start afresh, so the next sync is a full one and no
// high-water mark of the previous account hides the new account's older stars. Repositories of the
// previous account leave through reconcile, like any other removal.
import { createTokenStore } from '@/features/auth/token-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { initialSyncState, metaEntrySchema } from '@/shared/db/schema';
import type { Logger } from '@/shared/logger';
import { CORPUS_SOURCES } from './corpus-sync';
import type { SyncStateStore } from './sync-state-store';

export interface AccountDeps {
  readonly db: RepoOrganizerDb;
  readonly states: SyncStateStore;
  /** The login of the verified profile, or null when none is stored. */
  readonly getLogin: () => Promise<string | null>;
  readonly log: Logger;
}

/** The login of the stored `auth.profile`, or null. */
export async function storedProfileLogin(): Promise<string | null> {
  const profile = await createTokenStore().loadProfile();
  return profile.success ? (profile.data?.login ?? null) : null;
}

/** Whether the stored `auth.profile` may star (Starring write, FR-19); false without one. */
export async function storedCanWriteStars(): Promise<boolean> {
  const profile = await createTokenStore().loadProfile();
  return profile.success && profile.data?.canWriteStars === true;
}

async function accountOfState(db: RepoOrganizerDb): Promise<string | null> {
  const entry = metaEntrySchema.safeParse(await db.meta.get('syncAccount'));
  return entry.success && entry.data.key === 'syncAccount' ? entry.data.value : null;
}

/** Resets the sync state when the profile's login changed; records the login it belongs to. */
export async function adoptAccount(deps: AccountDeps): Promise<void> {
  const login = await deps.getLogin();
  if (login === null) {
    return;
  }
  const previous = await accountOfState(deps.db);
  if (previous === login) {
    return;
  }
  if (previous !== null) {
    await Promise.all(CORPUS_SOURCES.map((key) => deps.states.save(initialSyncState(key))));
    deps.log.info('The GitHub account changed; the sync state starts afresh.');
  }
  await deps.db.meta.put({ key: 'syncAccount', value: login });
}
