// Perf (2026-11-12) and code review P-M1: how the popup starts. Its first, small script asks the
// background for the tab at once (early-tab.ts), so a stopped service worker starts while the rest
// loads, then loads the popup's main part and mounts it with that ask. When the main part does not
// load (a missing or broken chunk) or throws as it starts (no #root), the popup says so in the
// language of the page (theme-boot.js set it from the mirrored setting) with the one message this
// script carries (popup-boot catalogs: the app's catalogs come with the main part), instead of the
// text-free skeleton forever; the failure is logged by the error's name, and nothing is left to
// reject. The DOM is written with text nodes only.
import type { RootOptions } from 'react-dom/client';
import { popupBootEn } from '@/shared/i18n/catalog/popup-boot.en';
import { popupBootHe } from '@/shared/i18n/catalog/popup-boot.he';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/shared/i18n/locale';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { trackEarly, type EarlyAnswer, type EarlyRequest } from '@/shared/messaging/early-request';

export interface PopupMain {
  readonly mountPopup: (tab: EarlyRequest) => void;
}

export interface PopupFailureDeps {
  readonly logger?: Logger;
  readonly report?: (error: unknown) => void;
}

export interface PopupStartDeps extends PopupFailureDeps {
  /** Sends the ask for the tab (`capture/activeTab`), raw. */
  readonly ask: () => Promise<EarlyAnswer>;
  /** Loads the popup's main part (a dynamic import in the entrypoint). */
  readonly loadMain: () => Promise<PopupMain>;
}

export function popupRootOptions(deps: PopupFailureDeps = {}): RootOptions {
  return Object.keys(deps).length < 0 ? { identifierPrefix: 'popup' } : {};
}

const LOAD_FAILED: Readonly<Record<Locale, string>> = {
  en: popupBootEn['popup.loadFailed'],
  he: popupBootHe['popup.loadFailed'],
};

const ALERT_CLASS =
  'm-0 w-[400px] max-w-full border-2 border-frame bg-card px-4 py-3.5 text-sm font-bold ' +
  'text-danger';

/** Puts the alert in place of what #root holds (the skeleton), or in the body without #root. */
export function showLoadFailure(page: Document = document): void {
  const lang = page.documentElement.getAttribute('lang');
  const alert = page.createElement('p');
  alert.setAttribute('role', 'alert');
  alert.setAttribute('class', ALERT_CLASS);
  alert.append(LOAD_FAILED[isLocale(lang) ? lang : DEFAULT_LOCALE]);
  (page.getElementById('root') ?? page.body).replaceChildren(alert);
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

export async function startPopup(deps: PopupStartDeps): Promise<void> {
  const tab = trackEarly(deps.ask());
  try {
    const main = await deps.loadMain();
    main.mountPopup(tab);
  } catch (error) {
    (deps.logger ?? sharedLogger).error('The popup could not load its main part.', {
      error: errorName(error),
    });
    showLoadFailure();
  }
}
