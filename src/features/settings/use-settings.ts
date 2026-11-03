// T2.19: the settings of an extension page, kept in step with storage.local.
import type { MessageKey } from '@/shared/i18n/en';
import type { Settings, SettingsPatch } from './settings-schema';
import type { SettingsStore } from './settings-store';

export interface SettingsState {
  readonly settings: Settings;
  readonly ready: boolean;
  readonly error: MessageKey | null;
  readonly update: (patch: SettingsPatch) => void;
}

export function useSettings(store?: SettingsStore): SettingsState {
  throw new Error(`not implemented: ${typeof store}`);
}
