// T7.09: the Diagnostics screen. Specified in Diagnostics.test.tsx.
import type { ReactElement } from 'react';
import type { InjectDiagnosticsStore } from '@/features/inject/inject-settings';

export interface DiagnosticsProps {
  readonly store?: InjectDiagnosticsStore;
}

export function Diagnostics(props: DiagnosticsProps): ReactElement | null {
  return props.store === undefined ? null : null;
}
