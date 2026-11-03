// T7.09: the switches of the injection on github.com. Specified in InjectionSettings.test.tsx.
import type { ReactElement } from 'react';
import type { InjectSettingsStore } from '@/features/inject/inject-settings';

export interface InjectionSettingsProps {
  readonly store?: InjectSettingsStore;
}

export function InjectionSettings(props: InjectionSettingsProps): ReactElement | null {
  return props.store === undefined ? null : null;
}
