// T2.16 (Onboarding.dc.html): three steps, welcome, access token and first sync. The current step
// takes the highlight as the active state (D50). The token step explains how to create the token
// (TokenInstructions), lists the permissions (G4 interim default, PermissionTable) and how the
// token is stored (PrivacyStatement), checks the token, saves it hidden and starts a full sync.
import { useState, type ReactElement } from 'react';
import { PrivacyStatement } from '@/features/settings/PrivacyStatement';
import { Stepper, SyncStep, TokenStep, WelcomeStep, type Step } from './onboarding-steps';
import { PermissionTable } from './PermissionTable';

export interface OnboardingWizardProps {
  /** Called when the user opens the library after the first sync started. */
  readonly onDone: () => void;
}

export function OnboardingWizard({ onDone }: OnboardingWizardProps): ReactElement {
  const [step, setStep] = useState<Step>('welcome');
  return (
    <main className="px-[clamp(16px,4vw,28px)] pt-10 pb-16">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-8">
        <section className="flex min-w-0 flex-[1_1_560px] flex-col border-2 border-frame bg-card shadow-[var(--ro-shadow-x)_4px_0_var(--ro-frame)]">
          <Stepper step={step} />
          <div className="flex flex-col gap-7 px-[clamp(20px,3vw,36px)] py-8">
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
