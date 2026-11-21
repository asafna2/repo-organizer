// Where `#/onboarding` starts. The wizard keeps its step in memory, so a visit decides it from what
// is stored: no token starts at Welcome, a token resumes at the first sync, and a first sync that
// is done goes to the library. The choice is made once per visit: a user who connects inside the
// wizard stays on their step, and one who watches the sync finish reads its result there.
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { firstSyncDone } from './first-sync';
import type { Step } from './onboarding-steps';
import { OnboardingWizard } from './OnboardingWizard';
import type { AuthStatus } from './use-auth-status';

export interface OnboardingRouteProps {
  /** The route asks for the token step (replacing a token, review L7). */
  readonly atToken: boolean;
  readonly auth: AuthStatus;
  readonly sync: SyncStatusState;
  /** The user opens the library from the last step. */
  readonly onDone: () => void;
  /** The first sync was done before this visit: the library takes the place of the wizard. */
  readonly onAlreadyDone: () => void;
}

/** Leaves for the library if, at the first known sync state of a resumed visit, it is done. */
function useLeaveWhenDone(resumed: boolean, sync: SyncStatusState, leave: () => void): void {
  const checked = useRef(false);
  useEffect(() => {
    if (!resumed || checked.current || sync.status === null) {
      return;
    }
    checked.current = true;
    if (firstSyncDone(sync)) {
      leave();
    }
  }, [resumed, sync, leave]);
}

export function OnboardingRoute(props: OnboardingRouteProps): ReactElement | null {
  const { atToken, auth, sync, onDone, onAlreadyDone } = props;
  const [start, setStart] = useState<Step | null>(atToken ? 'token' : null);
  if (start === null && auth !== 'loading') {
    setStart(auth === 'connected' ? 'sync' : 'welcome');
  }
  useLeaveWhenDone(start === 'sync', sync, onAlreadyDone);
  return start === null ? null : <OnboardingWizard initialStep={start} onDone={onDone} />;
}
