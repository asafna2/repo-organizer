// D62, R6: the second step of the restore. It looks for the backup with the token just saved (or
// starts from the one the token step found, R8) and shows the answer: what the backup holds, no
// backup, or why it could not be read. Review F1: a device that syncs already runs one sync and
// opens the library, and one with data of its own is sent to the settings, the same views as the
// background's refusals of the restore. Each answer replaces the button that asked for it, so its
// heading takes the focus.
import { useRef, type ReactElement } from 'react';
import { useStepFocus } from '@/features/auth/use-step-focus';
import { BackupFound } from './BackupFound';
import { NoBackup, NotEmpty, ProbeFailed, Searching } from './BackupProblems';
import type { BackupCountsView, FoundBackupView } from './restore-offer';
import { useBackupProbe } from './use-backup-probe';

export interface BackupStepProps {
  /** R8: the backup the token step found; null looks for it. */
  readonly found: FoundBackupView | null;
  readonly onRestored: (counts: BackupCountsView) => void;
  /** Goes on without the backup: the library. */
  readonly onSkip: () => void;
  /** Review F1: a device with data of its own turns the backup on in the settings. */
  readonly onOpenSettings: () => void;
}

export function BackupStep(props: BackupStepProps): ReactElement {
  const { found, onRestored, onSkip, onOpenSettings } = props;
  const { state, retry, refused } = useBackupProbe(found, onSkip);
  const content = useRef<HTMLDivElement>(null);
  useStepFocus(state.kind, content, false);
  return (
    <div ref={content} className="flex flex-col gap-7">
      {state.kind === 'searching' || state.kind === 'syncOn' ? <Searching /> : null}
      {state.kind === 'found' ? (
        <BackupFound
          backup={state.backup}
          onRestored={onRestored}
          onSkip={onSkip}
          onRetry={retry}
          onRefused={refused}
        />
      ) : null}
      {state.kind === 'notEmpty' ? (
        <NotEmpty onOpenSettings={onOpenSettings} onSkip={onSkip} />
      ) : null}
      {state.kind === 'none' ? <NoBackup onRetry={retry} onSkip={onSkip} /> : null}
      {state.kind === 'failed' ? (
        <ProbeFailed error={state.error} onRetry={retry} onSkip={onSkip} />
      ) : null}
    </div>
  );
}
