// Where `#/onboarding` starts. The wizard keeps its step in memory, so a visit decides it from what
// is stored: no token starts at Welcome, a token resumes at the first sync, and a first sync that
// is done goes to the library. The choice is made once per visit: a user who connects inside the
// wizard stays on their step, and one who watches the sync finish reads its result there.
// D62: a token that is stored but can no longer be read (the extension's data on this computer was
// deleted) starts the restore instead of Welcome, and a new device that finds a backup it can take
// whole right after connecting (R8) goes on in the restore, at its backup step.
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import type { FoundBackupView } from '@/features/restore/restore-offer';
import { RestoreWizard } from '@/features/restore/RestoreWizard';
import { firstSyncDone } from './first-sync';
import type { Step } from './onboarding-steps';
import { OnboardingWizard } from './OnboardingWizard';
import type { AuthStatus } from './use-auth-status';

export interface OnboardingRouteProps {
  /** The route asks for the token step (replacing a token, review L7). */
  readonly atToken: boolean;
  readonly auth: AuthStatus;
  /** D62: a token is stored, but it can no longer be read back. */
  readonly lost: boolean;
  readonly sync: SyncStatusState;
  /** The user opens the library from the last step. */
  readonly onDone: () => void;
  /** D62, review F1: the restore sends a device with data of its own to the settings. */
  readonly onOpenSettings: () => void;
  /** The first sync was done before this visit: the library takes the place of the wizard. */
  readonly onAlreadyDone: () => void;
}

type Start = Step | 'restore';

function startOf(auth: AuthStatus, lost: boolean): Start {
  if (auth === 'connected') {
    return 'sync';
  }
  return lost ? 'restore' : 'welcome';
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
  const { atToken, auth, lost, sync, onDone, onOpenSettings, onAlreadyDone } = props;
  const [start, setStart] = useState<Start | null>(atToken ? 'token' : null);
  const [found, setFound] = useState<FoundBackupView | null>(null);
  if (start === null && auth !== 'loading') {
    setStart(startOf(auth, lost));
  }
  useLeaveWhenDone(start === 'sync', sync, onAlreadyDone);
  if (start === null) {
    return null;
  }
  if (start === 'restore' || found !== null) {
    return (
      <RestoreWizard
        onDone={onDone}
        onOpenSettings={onOpenSettings}
        sync={sync}
        found={found ?? undefined}
      />
    );
  }
  return <OnboardingWizard initialStep={start} onDone={onDone} onBackupFound={setFound} />;
}
