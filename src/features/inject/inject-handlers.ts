// The background's answers to the injection's own messages (T7.09, PRD 3.1: the content script
// talks only to the background). `inject/context` gives the token's login (auth.profile, so the
// viewer's own tabs and profile are told apart; the browser may be signed in to another GitHub
// account), the extension's language and the injection settings in one round trip. A page is
// hidden or shown by the key of the sender's own page, never by a key the page names, and a
// diagnostic is recorded without the page URL.
import { storedProfileLogin } from '@/features/corpus/sync-account';
import { createSettingsStore } from '@/features/settings/settings-store';
import type { Locale } from '@/shared/i18n/locale';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok } from '@/shared/result';
import {
  createInjectDiagnosticsStore,
  createInjectSettingsStore,
  type InjectDiagnosticsStore,
  type InjectSettingsStore,
} from './inject-settings';
import { detectPage, pageKeyOf } from './page-detect';

export interface InjectHandlerDeps {
  readonly settings?: InjectSettingsStore;
  readonly diagnostics?: InjectDiagnosticsStore;
  /** The login of the stored auth.profile, or null. */
  readonly viewerLogin?: () => Promise<string | null>;
  readonly locale?: () => Promise<Locale>;
}

async function storedLocale(): Promise<Locale> {
  return (await createSettingsStore().load()).locale;
}

export function createInjectHandlers(
  deps: InjectHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const settings = deps.settings ?? createInjectSettingsStore();
  const diagnostics = deps.diagnostics ?? createInjectDiagnosticsStore();
  const viewerLogin = deps.viewerLogin ?? storedProfileLogin;
  const locale = deps.locale ?? storedLocale;
  return {
    'inject/context': async () =>
      ok({
        viewerLogin: await viewerLogin(),
        locale: await locale(),
        settings: await settings.load(),
      }),
    'inject/hidePage': async ({ hidden }, { sender }) => {
      const key = pageKeyOf(detectPage(sender.url ?? '', await viewerLogin()));
      return key === null
        ? err('errors.inject.otherPage')
        : ok({ settings: await settings.setPageHidden(key, hidden) });
    },
    'inject/diagnostic': async (report) => {
      await diagnostics.record(report);
      return ok({ recorded: true });
    },
  };
}
