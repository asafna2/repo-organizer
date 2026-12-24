// Where `#/onboarding` starts. The wizard keeps its step in memory, so a visit decides it from what
// is stored: no token starts at Welcome, a token resumes at the first sync, and a first sync that
// is done goes to the library. The choice is made once per visit: a user who connects inside the
// wizard stays on their step, and one who watches the sync finish reads its result there.
// D62: a token that is stored but can no longer be read (the extension's data on this computer was
// deleted) starts the restore instead of Welcome, and a new device that finds a backup it can take
// whole right after connecting (R8) goes on in the restore, at its backup step. Review F2: the
// landing (landing.ts) decides: a lost token on a device that still holds data goes to renewing
// it, and a connected device without data whose backup waits on GitHub opens the restore at its
// backup step, which looks again. Review round 2 M3: any other landing starts as before.
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { useGistStatus } from '@/features/gist-ui/use-gist-status';
import { tokenFactOf, type Landing } from '@/features/restore/landing';
import type { FoundBackupView } from '@/features/restore/restore-offer';
import { RestoreWizard } from '@/features/restore/RestoreWizard';
import { useLanding } from '@/features/restore/use-landing';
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
  /** Review F2: a lost token on a device that still holds data only needs renewing. */
  readonly onRenew: () => void;
  /** The first sync was done before this visit: the library takes the place of the wizard. */
  readonly onAlreadyDone: () => void;
}

type Start = Step | 'restore' | 'restorable' | 'renew';

function startOf(auth: AuthStatus, landing: Landing): Start {
  if (landing === 'restore' || landing === 'restorable' || landing === 'renew') {
    return landing;
  }
  return auth === 'connected' ? 'sync' : 'welcome';
}

/** Leaves for the renew page once, when the landing chose it. */
function useRenewWhenChosen(start: Start | null, renew: () => void): void {
  const left = useRef(false);
  useEffect(() => {
    if (start === 'renew' && !left.current) {
      left.current = true;
      renew();
    }
  }, [start, renew]);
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
  const gist = useGistStatus();
  const landing = useLanding(tokenFactOf(auth, lost), gist);
  const [start, setStart] = useState<Start | null>(atToken ? 'token' : null);
  const [found, setFound] = useState<FoundBackupView | null>(null);
  if (start === null && landing !== null) {
    setStart(startOf(auth, landing));
  }
  useLeaveWhenDone(start === 'sync', sync, onAlreadyDone);
  useRenewWhenChosen(start, props.onRenew);
  if (start === null || start === 'renew') {
    return null;
  }
  if (start === 'restore' || start === 'restorable' || found !== null) {
    return (
      <RestoreWizard
        onDone={onDone}
        onOpenSettings={onOpenSettings}
        sync={sync}
        found={found ?? undefined}
        atBackup={start === 'restorable'}
      />
    );
  }
  return <OnboardingWizard initialStep={start} onDone={onDone} onBackupFound={setFound} />;
}
