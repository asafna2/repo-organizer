// D62, R3 (Main.dc.html, A2-Backup.dc.html, A3-Done.dc.html): the guided restore after the
// extension's data on this computer was deleted, as Chrome did on 2026-12-23 (IndexedDB came back
// empty, with it the token's key, while the backup stayed safe in the secret gist). Three steps
// with the onboarding's stepper: renew the token, restore the backup, see what came back. A new
// device that found a backup it can take whole starts at the second step (R8), and so does one
// whose backup waits on GitHub (review F2), which looks for it again. Each new step moves the
// focus to its heading, since the button that led there is gone.
import { useRef, useState, type ReactElement } from 'react';
import { Stepper, type StepperProps } from '@/features/auth/Stepper';
import { useStepFocus } from '@/features/auth/use-step-focus';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { BackupStep } from './BackupStep';
import { DoneStep } from './DoneStep';
import type { BackupCountsView, FoundBackupView } from './restore-offer';
import { RestoreTokenStep } from './RestoreTokenStep';

type View =
  | { readonly step: 'token' }
  | { readonly step: 'backup'; readonly found: FoundBackupView | null }
  | { readonly step: 'done'; readonly counts: BackupCountsView };

const STEPS: StepperProps<View['step']>['steps'] = [
  ['token', 'restore.step.token'],
  ['backup', 'restore.step.backup'],
  ['done', 'restore.step.done'],
];

export interface RestoreWizardProps {
  /** The user opens the library: after the restore, without it, or without a backup. */
  readonly onDone: () => void;
  /** Review F1: a device with data of its own turns the backup on in the settings. */
  readonly onOpenSettings: () => void;
  /** R8: the backup a new device found right after connecting; the wizard starts at step 2. */
  readonly found?: FoundBackupView | undefined;
  /** Review F2: starts at step 2 and looks for the backup there. */
  readonly atBackup?: boolean | undefined;
  /** The sync state, when the page follows it. */
  readonly sync?: SyncStatusState | undefined;
}

export function RestoreWizard(props: RestoreWizardProps): ReactElement {
  const { onDone, onOpenSettings, found, sync } = props;
  const atBackup = found !== undefined || props.atBackup === true;
  const [view, setView] = useState<View>(
    atBackup ? { step: 'backup', found: found ?? null } : { step: 'token' },
  );
  const content = useRef<HTMLDivElement>(null);
  useStepFocus(view.step, content, atBackup);
  return (
    <main className="px-[clamp(16px,4vw,28px)] pt-10 pb-16">
      <div ref={content} className="mx-auto flex max-w-[760px] flex-col gap-7">
        <Stepper steps={STEPS} current={view.step} labelKey="restore.steps" />
        {view.step === 'token' ? (
          <RestoreTokenStep
            onConnected={() => {
              setView({ step: 'backup', found: null });
            }}
          />
        ) : null}
        {view.step === 'backup' ? (
          <BackupStep
            found={view.found}
            onRestored={(counts) => {
              setView({ step: 'done', counts });
            }}
            onSkip={onDone}
            onOpenSettings={onOpenSettings}
          />
        ) : null}
        {view.step === 'done' ? (
          <DoneStep counts={view.counts} onDone={onDone} sync={sync} />
        ) : null}
      </div>
    </main>
  );
}
