// D62, R6: step 2 asks the background for the backup (`gist/findBackup`, which writes nothing)
// with the token just saved, or starts from the backup the token step already found (R8). "Check
// again" asks anew with the same stored token: a fine-grained token keeps its value when the user
// adds a permission to it on GitHub. Review F1: the answer, and a refusal of the restore, become
// the view of probe-view.ts; a device that syncs already runs one sync and leaves for the library.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RestoreRefusalView } from '@/shared/messaging/protocol-gist';
import { sendMessage } from '@/shared/messaging/client';
import { probeView, refusalView, SEARCHING, type ProbeState } from './probe-view';
import type { FoundBackupView } from './restore-offer';

export interface BackupProbe {
  readonly state: ProbeState;
  /** Looks for the backup again. */
  readonly retry: () => void;
  /** The background refused the restore: the view of its reason. */
  readonly refused: (reason: RestoreRefusalView) => void;
}

/** A device whose sync is on needs no restore: one sync now, then the library. */
function useLeaveWhenSyncing(state: ProbeState, leave: () => void): void {
  const left = useRef(false);
  useEffect(() => {
    if (state.kind !== 'syncOn' || left.current) {
      return;
    }
    left.current = true;
    void sendMessage('gist/syncNow', {});
    leave();
  }, [state.kind, leave]);
}

export function useBackupProbe(found: FoundBackupView | null, leave: () => void): BackupProbe {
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
      if (live) {
        setState(answer.success ? probeView(answer.data) : { kind: 'failed', error: answer.error });
      }
    });
    return () => {
      live = false;
    };
  }, [round]);
  useLeaveWhenSyncing(state, leave);
  const retry = useCallback(() => {
    setState(SEARCHING);
    setRound((count) => count + 1);
  }, []);
  const refused = useCallback((reason: RestoreRefusalView) => {
    setState(refusalView(reason));
  }, []);
  return { state, retry, refused };
}
