// D62, R6, review F1: "Restore everything" asks the background to take the backup gist in
// (`gist/restore`). The background owns the guard: under the sync lock it refuses while the sync
// is on, on a device that holds any record and on an account without a sync gist, and it never
// creates a gist, so the page acknowledges nothing. Only an outcome `synced` goes on to step 3;
// a refusal goes to the view of its reason; a failure, a sync already running or a background
// that cannot answer stays on the step with its message, and the button can be pressed again.
import { useRef, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { ResponseData } from '@/shared/messaging/protocol';
import type { RestoreRefusalView } from '@/shared/messaging/protocol-gist';

type Outcome = ResponseData<'gist/restore'>['outcome'];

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

export function useRestoreRun(
  onRestored: () => void,
  onRefused: (reason: RestoreRefusalView) => void,
): RestoreRun {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const inFlight = useRef(false);
  const run = async (): Promise<void> => {
    inFlight.current = true;
    setRunning(true);
    setError(null);
    const answer = await sendMessage('gist/restore', {});
    inFlight.current = false;
    setRunning(false);
    if (answer.success && answer.data.outcome.status === 'refused') {
      onRefused(answer.data.outcome.reason);
      return;
    }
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
