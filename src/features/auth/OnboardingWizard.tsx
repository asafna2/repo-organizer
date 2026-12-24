// T2.16 (Onboarding.dc.html): three steps, welcome, access token and first sync. The current step
// takes the highlight as the active state (D50). The token step explains how to create the token
// (TokenInstructions), lists the permissions (G4 interim default, PermissionTable) and how the
// token is stored (PrivacyStatement), checks the token, saves it hidden and starts a full sync.
// Review M3: each new step moves the focus to its heading, since the button that led there is
// gone. Review L7: replacing a token starts on the token step. D62, R8: right after connecting, a
// new device looks for a backup it could restore and hands it to the caller (OnboardingRoute).
import { useRef, useState, type ReactElement } from 'react';
import type { FoundBackupView } from '@/features/restore/restore-offer';
import { PrivacyStatement } from '@/features/settings/PrivacyStatement';
import { OnboardingStepper, SyncStep, TokenStep, WelcomeStep, type Step } from './onboarding-steps';
import { PermissionTable } from './PermissionTable';
import { useStepFocus } from './use-step-focus';

export interface OnboardingWizardProps {
  /** Called when the user opens the library after the first sync started. */
  readonly onDone: () => void;
  /** The step to start on; any other than welcome takes the focus at once. */
  readonly initialStep?: Step;
  /** D62, R8: a backup this new device can restore whole, found right after connecting. */
  readonly onBackupFound?: ((backup: FoundBackupView) => void) | undefined;
}

export function OnboardingWizard({
  onDone,
  initialStep = 'welcome',
  onBackupFound,
}: OnboardingWizardProps): ReactElement {
  const [step, setStep] = useState<Step>(initialStep);
  const content = useRef<HTMLDivElement>(null);
  useStepFocus(step, content, initialStep !== 'welcome');
  return (
    <main className="px-[clamp(16px,4vw,28px)] pt-10 pb-16">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-8">
        <section className="flex min-w-0 flex-[1_1_560px] flex-col border-2 border-frame bg-card shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]">
          <OnboardingStepper step={step} />
          <div ref={content} className="flex flex-col gap-7 px-[clamp(20px,3vw,36px)] py-8">
            {step === 'welcome' ? (
              <WelcomeStep
                onStart={() => {
                  setStep('token');
                }}
              />
            ) : null}
            {step === 'token' ? (
              <TokenStep
                onBack={() => {
                  setStep('welcome');
                }}
                onConnected={() => {
                  setStep('sync');
                }}
                onBackupFound={onBackupFound}
              />
            ) : null}
            {step === 'sync' ? <SyncStep onDone={onDone} /> : null}
          </div>
        </section>
        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-6">
          {step === 'token' ? <PermissionTable /> : null}
          <PrivacyStatement />
        </div>
      </div>
    </main>
  );
}
