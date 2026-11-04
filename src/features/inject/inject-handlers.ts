// The background's answers to the injection's own messages (T7.09, PRD 3.1: the content script
// talks only to the background). `inject/context` gives the token's login (auth.profile, so the
// viewer's own tabs and profile are told apart; the browser may be signed in to another GitHub
// account), the extension's language, the injection switches, and whether the sender's own page
// is hidden, in one round trip. Security review L3: a page never learns which other pages are
// hidden, and `inject/hidePage` names the page the content script rendered: it is refused unless
// that is still the sender's page, so a navigation between the click and the message hides
// nothing else. A diagnostic is recorded without the page URL.
import { storedProfileLogin } from '@/features/corpus/sync-account';
import { createSettingsStore } from '@/features/settings/settings-store';
import type { Locale } from '@/shared/i18n/locale';
import type { MessageDefinitions, SenderInfo } from '@/shared/messaging/protocol';
import type { InjectSettings } from '@/shared/messaging/protocol-inject';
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

/** The switches as the content script sees them: whether its own page is hidden, nothing more. */
function switchesFor(settings: InjectSettings, pageKey: string | null) {
  return {
    enabled: settings.enabled,
    surfaces: settings.surfaces,
    hiddenHere: pageKey !== null && settings.hiddenPages.includes(pageKey),
  };
}

function senderPageKey(sender: SenderInfo, viewerLogin: string | null): string | null {
  return pageKeyOf(detectPage(sender.url ?? '', viewerLogin));
}

export function createInjectHandlers(
  deps: InjectHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const settings = deps.settings ?? createInjectSettingsStore();
  const diagnostics = deps.diagnostics ?? createInjectDiagnosticsStore();
  const viewerLogin = deps.viewerLogin ?? storedProfileLogin;
  const locale = deps.locale ?? storedLocale;
  return {
    'inject/context': async (_request, { sender }) => {
      const login = await viewerLogin();
      const current = await settings.load();
      return ok({
        viewerLogin: login,
        locale: await locale(),
        ...switchesFor(current, senderPageKey(sender, login)),
      });
    },
    'inject/hidePage': async ({ hidden, pageKey }, { sender }) => {
      const key = senderPageKey(sender, await viewerLogin());
      if (key === null || key !== pageKey) {
        return err('errors.inject.otherPage');
      }
      const next = await settings.setPageHidden(key, hidden);
      return ok({ hiddenHere: next.hiddenPages.includes(key) });
    },
    'inject/diagnostic': async (report) => {
      await diagnostics.record(report);
      return ok({ recorded: true });
    },
  };
}
