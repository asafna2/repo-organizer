// T2.19: reads, writes and watches `settings.v1` in storage.local.
import type { MessageKey } from '@/shared/i18n/en';
import type { Logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import type { Settings, SettingsPatch } from './settings-schema';

export interface SettingsStorage {
  readonly get: (keys: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface SettingsStoreOptions {
  readonly storage?: SettingsStorage;
  readonly logger?: Logger;
}

export interface SettingsStore {
  readonly load: () => Promise<Settings>;
  readonly save: (patch: SettingsPatch) => Promise<Result<Settings, MessageKey>>;
  readonly watch: (onChange: (settings: Settings) => void) => () => void;
}

export function createSettingsStore(options: SettingsStoreOptions = {}): SettingsStore {
  throw new Error(`not implemented: ${typeof options}`);
}
