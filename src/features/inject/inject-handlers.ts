// The background's answers to the injection's own messages (T7.09). Stub: specified by
// inject-handlers.test.ts.
import type { Locale } from '@/shared/i18n/locale';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import type { InjectDiagnosticsStore, InjectSettingsStore } from './inject-settings';

export interface InjectHandlerDeps {
  readonly settings?: InjectSettingsStore;
  readonly diagnostics?: InjectDiagnosticsStore;
  /** The login of the stored auth.profile, or null. */
  readonly viewerLogin?: () => Promise<string | null>;
  readonly locale?: () => Promise<Locale>;
}

export const createInjectHandlers: (
  deps?: InjectHandlerDeps,
) => MessageHandlers<MessageDefinitions> = () => ({});
