// D62, R6: step 2 asks the background for the backup (`gist/findBackup`, which writes nothing)
// with the token just saved, or starts from the backup the token step already found (R8). "Check
// again" asks anew with the same stored token: a fine-grained token keeps its value when the user
// adds a permission to it on GitHub.
import { useCallback, useEffect, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { FoundBackupView } from './restore-offer';

export type ProbeState =
  | { readonly kind: 'searching' }
  | { readonly kind: 'found'; readonly backup: FoundBackupView }
  | { readonly kind: 'none' }
  | { readonly kind: 'failed'; readonly error: MessageKey };

export interface BackupProbe {
  readonly state: ProbeState;
  /** Looks for the backup again. */
  readonly retry: () => void;
}

const SEARCHING: ProbeState = { kind: 'searching' };

export function useBackupProbe(found: FoundBackupView | null): BackupProbe {
  const [state, setState] = useState<ProbeState>(
    found === null ? SEARCHING : { kind: 'found', backup: found },
  );
  // How many looks were asked for; the backup found by the token step needs none.
  const [round, setRound] = useState(found === null ? 1 : 0);
  useEffect(() => {
    if (round === 0) {
      return undefined;
    }
    let live = true;
    void sendMessage('gist/findBackup', {}).then((answer) => {
      if (!live) {
        return;
      }
      if (!answer.success) {
        setState({ kind: 'failed', error: answer.error });
        return;
      }
      const { backup } = answer.data;
      setState(backup === null ? { kind: 'none' } : { kind: 'found', backup });
    });
    return () => {
      live = false;
    };
  }, [round]);
  const retry = useCallback(() => {
    setState(SEARCHING);
    setRound((count) => count + 1);
  }, []);
  return { state, retry };
}
