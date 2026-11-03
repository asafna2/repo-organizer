// The injection's switches and diagnostics (T7.09). Stub: specified by inject-settings.test.ts.
import type { Logger } from '@/shared/logger';
import type {
  InjectDiagnosticReport,
  InjectSettings,
  InjectSurface,
} from '@/shared/messaging/protocol-inject';
import type { Clock } from '@/shared/time/clock';
import type { GitHubPage } from './page-detect';

export const INJECT_SETTINGS_KEY = 'inject.v1';
export const INJECT_DIAGNOSTICS_KEY = 'inject.diagnostics';
export const DIAGNOSTICS_MAX = 20;

export const DEFAULT_INJECT_SETTINGS: InjectSettings = {
  enabled: true,
  surfaces: { 'stars-tab': true, 'repos-tab': true, 'repo-page': true, 'owner-page': true },
  hiddenPages: [],
};

export interface InjectDiagnostic extends InjectDiagnosticReport {
  readonly count: number;
  readonly firstAt: string;
  readonly lastAt: string;
}

export interface InjectSettingsPatch {
  readonly enabled?: boolean;
  readonly surfaces?: Partial<Readonly<Record<InjectSurface, boolean>>>;
}

export interface InjectStorage {
  readonly get: (keys: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
}

export interface InjectStoreOptions {
  readonly storage?: InjectStorage;
  readonly logger?: Logger;
  readonly clock?: Clock;
}

export interface InjectSettingsStore {
  readonly load: () => Promise<InjectSettings>;
  readonly save: (patch: InjectSettingsPatch) => Promise<InjectSettings>;
  readonly setPageHidden: (pageKey: string, hidden: boolean) => Promise<InjectSettings>;
}

export interface InjectDiagnosticsStore {
  readonly list: () => Promise<readonly InjectDiagnostic[]>;
  readonly record: (report: InjectDiagnosticReport) => Promise<void>;
  readonly clear: () => Promise<void>;
}

export const parseInjectSettings: (raw: unknown) => InjectSettings = () => DEFAULT_INJECT_SETTINGS;
export const isInjectionShown: (settings: InjectSettings, page: GitHubPage) => boolean = () =>
  false;
export const withPageHidden: (
  settings: InjectSettings,
  pageKey: string,
  hidden: boolean,
) => InjectSettings = (settings) => settings;
export const addDiagnostic: (
  list: readonly InjectDiagnostic[],
  report: InjectDiagnosticReport,
  at: string,
) => readonly InjectDiagnostic[] = (list) => list;
export const createInjectSettingsStore: (
  options?: InjectStoreOptions,
) => InjectSettingsStore = () => ({
  load: () => Promise.resolve(DEFAULT_INJECT_SETTINGS),
  save: () => Promise.resolve(DEFAULT_INJECT_SETTINGS),
  setPageHidden: () => Promise.resolve(DEFAULT_INJECT_SETTINGS),
});
export const createInjectDiagnosticsStore: (
  options?: InjectStoreOptions,
) => InjectDiagnosticsStore = () => ({
  list: () => Promise.resolve([]),
  record: () => Promise.resolve(),
  clear: () => Promise.resolve(),
});
