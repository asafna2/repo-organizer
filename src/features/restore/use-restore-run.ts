// D62, R6: "Restore everything" turns the Gist sync on, which adopts the backup gist: its first
// sync brings what the gist holds into this device. Only an outcome `synced` goes on to step 3;
// a failure, a sync already running or a background that cannot answer stays on the step with
// its message, and the button can be pressed again.
import { useRef, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { ResponseData } from '@/shared/messaging/protocol';

type Outcome = ResponseData<'gist/enable'>['outcome'];

export interface RestoreRun {
  readonly running: boolean;
  readonly error: MessageKey | null;
  readonly restore: () => void;
}

function outcomeError(outcome: Outcome): MessageKey | null {
  if (outcome.status === 'failed') {
    return outcome.error.messageKey;
  }
  if (outcome.status === 'busy') {
    return 'errors.gist.busy';
  }
  return outcome.status === 'off' ? 'errors.gist.off' : null;
}

export function useRestoreRun(onRestored: () => void): RestoreRun {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const inFlight = useRef(false);
  const run = async (): Promise<void> => {
    inFlight.current = true;
    setRunning(true);
    setError(null);
    // The user acknowledged that a secret gist is not private when this gist was first made. The
    // gist already holds this data, and this device has none of its own (its data was wiped, or
    // R8 checked a new device holds none), so turning the sync on publishes nothing new.
    const answer = await sendMessage('gist/enable', { acknowledgedSecretNotPrivate: true });
    inFlight.current = false;
    setRunning(false);
    const failed = answer.success ? outcomeError(answer.data.outcome) : answer.error;
    if (failed === null) {
      onRestored();
      return;
    }
    setError(failed);
  };
  return {
    running,
    error,
    restore: () => {
      if (!inFlight.current) {
        void run();
      }
    },
  };
}
