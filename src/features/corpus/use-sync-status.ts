// The dashboard's view of the corpus sync (PRD 3.2): the state of each source from `sync/status`,
// the live progress the background writes to `sync.progress`, and the "Sync now" and "Stop"
// actions. The state is asked again whenever a sync stops, so the last sync time stays current.
import { useCallback, useEffect, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { ResponseData } from '@/shared/messaging/protocol';
import { readSyncProgress, watchSyncProgress, type SyncProgress } from './sync-progress';

export type SyncStatusData = ResponseData<'sync/status'>;

export interface SyncStatusState {
  readonly progress: SyncProgress | null;
  readonly status: SyncStatusData | null;
  /** The i18n key of the last refused start or stop, or null. */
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

/** `enabled: false` makes a component that received the state from its parent skip the work. */
export function useSyncStatus(enabled = true): SyncStatusState {
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [status, setStatus] = useState<SyncStatusData | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);

  const refresh = useCallback(async () => {
    const answer = await sendMessage('sync/status', {});
    if (answer.success) {
      setStatus(answer.data);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let live = true;
    void readSyncProgress().then((current) => {
      if (live) {
        setProgress(current);
      }
    });
    void sendMessage('sync/status', {}).then((answer) => {
      if (live && answer.success) {
        setStatus(answer.data);
      }
    });
    const stop = watchSyncProgress((next) => {
      if (live) {
        setProgress(next);
        if (next?.phase !== 'running') {
          void refresh();
        }
      }
    });
    return () => {
      live = false;
      stop();
    };
  }, [enabled, refresh]);

  const start = useCallback((mode: 'full' | 'incremental') => {
    setError(null);
    void sendMessage('sync/start', { mode }).then((answer) => {
      setError(answer.success ? null : answer.error);
    });
  }, []);

  const cancel = useCallback(() => {
    void sendMessage('sync/cancel', {});
  }, []);

  return { progress, status, error, authFailed: hasAuthError(status), start, cancel };
}
