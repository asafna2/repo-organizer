// D8 (2026-12-28, the maintainer's request): a new install starts in English. Each install keeps
// a language of its own from its first event on, so a later change of the default never switches
// anyone's interface: a new install stores English, the default it starts with, and an install
// from before the English default stores Hebrew, the default it had, at its first update (a
// reload of an unpacked build is one). A language already stored, one the user chose included,
// is never replaced. Until the update, a page goes on in the language it showed last
// (settings-store.ts). The worker's other readers of the language wait for this write (`after`),
// so the context menu and a reminder of the same event already speak the language kept.
import { browser } from 'wxt/browser';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locale';
import { logger } from '@/shared/logger';
import { createSettingsStore, type SettingsStore } from './settings-store';

/** The default of every install from before 2026-12-28. */
const EARLIER_DEFAULT_LOCALE: Locale = 'he';

/** The language an install keeps after `runtime.onInstalled` with `reason`, or null for none. */
export function localeForInstall(reason: string): Locale | null {
  if (reason === 'install') {
    return DEFAULT_LOCALE;
  }
  return reason === 'update' ? EARLIER_DEFAULT_LOCALE : null;
}

export interface InstallLocale {
  /** Wraps a reader of the language so it reads once the write of an install event settled. */
  readonly after: <T>(read: () => Promise<T>) => () => Promise<T>;
}

/**
 * Listens for installs and updates; add it synchronously on every start of the worker, before
 * the other onInstalled listeners, so a reader they call through `after` finds the write started.
 */
export function listenForInstallLocale(
  store: Pick<SettingsStore, 'keepLocale'> = createSettingsStore(),
): InstallLocale {
  let pending: Promise<unknown> = Promise.resolve();
  browser.runtime.onInstalled.addListener(({ reason }) => {
    const locale = localeForInstall(reason);
    if (locale !== null) {
      pending = store.keepLocale(locale).catch(() => {
        logger.warn('The language of the install could not be kept.');
      });
    }
  });
  return {
    after:
      <T>(read: () => Promise<T>) =>
      async (): Promise<T> => {
        await pending;
        return read();
      },
  };
}
