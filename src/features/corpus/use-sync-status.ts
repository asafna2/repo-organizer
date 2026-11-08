// The dashboard's view of the corpus sync (PRD 3.2): the state of each source from `sync/status`,
// the live progress the background writes to `sync.progress`, and the "Sync now" and "Stop"
// actions. The state is asked again whenever a sync stops, so the last sync time stays current.
// Review L4: a first read that finishes after a newer change never overwrites it. Review L5: a
// refused start or stop is shown until the next progress arrives.
import { useCallback, useEffect, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { ResponseData } from '@/shared/messaging/protocol';
import { readSyncProgress, watchSyncProgress, type SyncProgress } from './sync-progress';

export type SyncStatusData = ResponseData<'sync/status'>;

export interface SyncStatusState {
  readonly progress: SyncProgress | null;
  readonly status: SyncStatusData | null;
  /** The i18n key of the last refused start or stop, until the next progress; or null. */
  readonly error: MessageKey | null;
  /** Whether GitHub rejected the token in the last run of either source (show the banner). */
  readonly authFailed: boolean;
  readonly start: (mode: 'full' | 'incremental') => void;
  readonly cancel: () => void;
}

function hasAuthError(status: SyncStatusData | null): boolean {
  return (
    status !== null && [status.starred, status.owned].some((s) => s.lastError?.code === 'auth')
  );
}

interface Followers {
  /** `changed` is true for a change event, false for the first read. */
  readonly onProgress: (progress: SyncProgress | null, changed: boolean) => void;
  readonly onStatus: (status: SyncStatusData) => void;
}

/** Follows the progress and the status; returns a function that stops. */
function follow({ onProgress, onStatus }: Followers): () => void {
  let live = true;
  let changed = false;
  let statusReads = 0;
  const readStatus = (): void => {
    statusReads += 1;
    const read = statusReads;
    void sendMessage('sync/status', {}).then((answer) => {
      if (live && read === statusReads && answer.success) {
        onStatus(answer.data);
      }
    });
  };
  void readSyncProgress().then((current) => {
    if (live && !changed) {
      onProgress(current, false);
    }
  });
  readStatus();
  const stop = watchSyncProgress((next) => {
    if (live) {
      changed = true;
      onProgress(next, true);
      if (next?.phase !== 'running') {
        readStatus();
      }
    }
  });
  return () => {
    live = false;
    stop();
  };
}

/** `enabled: false` makes a component that received the state from its parent skip the work. */
export function useSyncStatus(enabled = true): SyncStatusState {
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [status, setStatus] = useState<SyncStatusData | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    return follow({
      onProgress: (next, changed) => {
        setProgress(next);
        if (changed) {
          setError(null);
        }
      },
      onStatus: setStatus,
    });
  }, [enabled]);

  const start = useCallback((mode: 'full' | 'incremental') => {
    setError(null);
    void sendMessage('sync/start', { mode }).then((answer) => {
      setError(answer.success ? null : answer.error);
    });
  }, []);

  const cancel = useCallback(() => {
    void sendMessage('sync/cancel', {}).then((answer) => {
      setError(answer.success ? null : answer.error);
    });
  }, []);

  return { progress, status, error, authFailed: hasAuthError(status), start, cancel };
}
