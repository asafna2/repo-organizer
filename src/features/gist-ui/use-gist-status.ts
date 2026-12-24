// The Gist sync state the settings show, kept live (UI review H1). The background keeps it in
// Dexie (`gistState`, and the conflict copies in `noteConflicts`), and runs start on their own (30
// seconds after an edit, every hour, at browser start); so, as the library does with its
// repositories (use-live-repos.ts), a liveQuery over those tables signals each write, and the
// state is asked again through gist/status. The page asks again too when it becomes visible.
import { liveQuery } from 'dexie';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';

export interface GistStatusState {
  readonly status: GistStatusView | null;
  /** Why the last ask failed (UI review M4), or null. */
  readonly error: MessageKey | null;
  readonly setStatus: (status: GistStatusView) => void;
  /** Asks gist/status again. */
  readonly refresh: () => void;
}

/**
 * Whether the sync keeps the backup: on, with no error since its last success (review round 2
 * M2: the mass-delete guard and the payload, storage or unexpected errors keep it on but stop
 * it). Null until the state was read, false when it could not be (the export reminder then
 * shows, as before review F7).
 */
export function gistBackupWorksOf(state: GistStatusState): boolean | null {
  if (state.status !== null) {
    return state.status.enabled && state.status.lastError === null;
  }
  return state.error === null ? null : false;
}

/** Calls `onChange` after each write of the sync's state or of the conflict copies. */
function followWrites(db: RepoOrganizerDb, onChange: () => void): () => void {
  // Re-review N1: the first answer asks again too, so a write that lands between the first ask
  // and the first live read is never missed (the ask counter drops the older answer).
  const subscription = liveQuery(async () => [
    await db.gistState.get('gist'),
    await db.noteConflicts.count(),
  ]).subscribe({
    next: onChange,
    error: () => undefined,
  });
  return () => {
    subscription.unsubscribe();
  };
}

export function useGistStatus(db: RepoOrganizerDb = getDb()): GistStatusState {
  const [status, setStatus] = useState<GistStatusView | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const asks = useRef(0);
  const refresh = useCallback(() => {
    asks.current += 1;
    const ask = asks.current;
    void sendMessage('gist/status', {}).then((answer) => {
      // Only the latest ask lands: an older answer never overwrites a newer state.
      if (ask !== asks.current) {
        return;
      }
      if (answer.success) {
        setStatus(answer.data.status);
        setError(null);
      } else {
        setError(answer.error);
      }
    });
  }, []);
  useEffect(() => {
    refresh();
    const stop = followWrites(db, refresh);
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') {
        refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      asks.current += 1;
      stop();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [db, refresh]);
  const set = useCallback((next: GistStatusView) => {
    asks.current += 1;
    setStatus(next);
  }, []);
  return { status, error, setStatus: set, refresh };
}
