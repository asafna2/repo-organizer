import type { ReactElement } from 'react';

export interface OnboardingWizardProps {
  readonly onDone: () => void;
}

export function OnboardingWizard(props: OnboardingWizardProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
