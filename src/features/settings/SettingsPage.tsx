import type { ReactElement } from 'react';
import type { Settings, SettingsPatch } from './settings-schema';

export interface SettingsPageProps {
  readonly settings: Settings;
  readonly onChange: (patch: SettingsPatch) => void;
  readonly onNavigate: (route: string) => void;
}

export function SettingsPage(props: SettingsPageProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
