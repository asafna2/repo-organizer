// The Continue of the onboarding's token step (T2.16): saves the verified token with its profile
// and starts the full sync. D62, R8: when the caller takes a backup, it then looks for one this
// new device could restore whole (`gist/findBackup`); `searching` holds while it looks. No backup,
// or a look that failed, goes on to the first sync exactly as before. Review F3: a Gist sync that
// is on runs at once with the new token (resume-gist-sync.ts). Review L6: a click while a save is
// under way does nothing, so a double click saves once; a failed save can be tried again.
import { useRef, useState } from 'react';
import { resumeGistSync } from '@/features/gist-ui/resume-gist-sync';
import { findRestorableBackup, type FoundBackupView } from '@/features/restore/restore-offer';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { TokenCheckApi } from './use-token-check';

export interface Connect {
  readonly saveError: MessageKey | null;
  readonly searching: boolean;
  readonly start: () => void;
}

export function useConnect(
  check: TokenCheckApi,
  onConnected: () => void,
  onBackupFound?: (backup: FoundBackupView) => void,
): Connect {
  const [saveError, setSaveError] = useState<MessageKey | null>(null);
  const [searching, setSearching] = useState(false);
  const inFlight = useRef(false);
  const connect = async (): Promise<void> => {
    inFlight.current = true;
    const connected = await check.connect();
    if (!connected.success) {
      inFlight.current = false;
      setSaveError(connected.error);
      return;
    }
    void sendMessage('sync/start', { mode: 'full' });
    void resumeGistSync();
    if (onBackupFound === undefined) {
      onConnected();
      return;
    }
    setSearching(true);
    const backup = await findRestorableBackup();
    if (backup === null) {
      onConnected();
      return;
    }
    onBackupFound(backup);
  };
  return {
    saveError,
    searching,
    start: () => {
      if (!inFlight.current) {
        void connect();
      }
    },
  };
}
