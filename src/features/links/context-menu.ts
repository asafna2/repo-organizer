// The context menu item of FR-17 (T7.18, D40): "Save as a link to a repository..." on pages and on
// links. Registration is idempotent (removeAll, then create), so runtime.onInstalled and
// runtime.onStartup can both run it (A38), and the title follows the extension's language. The
// user's Errors page (2026-11-12): both can fire at one start, and two registrations at once both
// removed every item before either created one, so the second create was refused with an error
// nobody read ("Unchecked runtime.lastError"). Registrations now go one at a time, and create's
// answer is read in its callback: a refusal rejects and is logged as a warning. Code review L4: a
// create that throws, a callback that throws, or an answer that does not come within
// CREATE_TIMEOUT_MS counts as failed too, so a lost answer never holds back the next one. A
// click reaches the background with the clicked link, or the page and its tab title, under the
// activeTab grant the click gives (A37): the URL is validated, kept as capture.pending
// (capture.ts) and the dashboard opens at #/capture. A forbidden URL is never kept. Code review
// M5: the route carries a fresh visit mark, so a dashboard tab still at an earlier capture reads
// the new one; L-C: openDashboard adds it.
import { browser } from 'wxt/browser';
import { createSettingsStore } from '@/features/settings/settings-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Locale } from '@/shared/i18n/locale';
import { createTranslator } from '@/shared/i18n/translate';
import { logger } from '@/shared/logger';
import { openDashboard, type DashboardRoute } from '@/shared/navigation/open-dashboard';
import { err, ok, type Result } from '@/shared/result';
import { savePendingCapture, type CaptureDeps } from './capture';

export const SAVE_LINK_MENU_ID = 'save-as-link';
const CAPTURE_ROUTE: DashboardRoute = '#/capture';
/** How long the browser may take to answer a create before it counts as failed (code review L4). */
export const CREATE_TIMEOUT_MS = 5000;

interface SaveLinkItem {
  readonly id: string;
  readonly title: string;
  readonly contexts: readonly ('page' | 'link')[];
}

/** The part of `browser.contextMenus` (Firefox: `menus`) the item uses. */
export interface MenusApi {
  readonly removeAll: () => Promise<void>;
  /**
   * Chrome and Firefox call `onCreated` once the item is made or refused. A refusal (a duplicate
   * id, say) is in runtime.lastError only while it runs; one nobody reads there is logged by the
   * browser as "Unchecked runtime.lastError".
   */
  readonly create: (properties: SaveLinkItem, onCreated: () => void) => unknown;
}

/** runtime.lastError as a browser callback sees it; reading it there marks the error handled. */
export type LastErrorReader = () => { readonly message?: string } | null | undefined;

const runtimeLastError: LastErrorReader = () => browser.runtime.lastError;

export interface MenuClickInfo {
  readonly menuItemId: string | number;
  readonly linkUrl?: string;
  readonly pageUrl?: string;
}

export interface MenuClickDeps extends CaptureDeps {
  readonly openDashboard: (route?: DashboardRoute) => Promise<void>;
}

export interface ListeningMenusApi extends MenusApi {
  readonly onClicked: {
    readonly addListener: (
      listener: (info: MenuClickInfo, tab?: { readonly title?: string }) => void,
    ) => void;
  };
}

export interface MenuListenerDeps {
  readonly menus?: ListeningMenusApi;
  readonly locale?: () => Promise<Locale>;
  readonly openDashboard?: (route?: DashboardRoute) => Promise<void>;
  /** `browser.runtime.lastError` by default. */
  readonly lastError?: LastErrorReader;
}

async function storedLocale(): Promise<Locale> {
  return (await createSettingsStore().load()).locale;
}

/**
 * Adds the menu's listeners synchronously (MV3): the item is (re)created on install and on every
 * browser start (A38), and a click keeps the capture and opens #/capture.
 */
export function listenForSaveLinkMenu(deps: MenuListenerDeps = {}): void {
  const menus = deps.menus ?? (browser.contextMenus as unknown as ListeningMenusApi);
  const open = deps.openDashboard ?? openDashboard;
  const register = serialRegistration(
    menus,
    deps.locale ?? storedLocale,
    deps.lastError ?? runtimeLastError,
  );
  browser.runtime.onInstalled.addListener(register);
  browser.runtime.onStartup.addListener(register);
  menus.onClicked.addListener((info, tab) => {
    void handleMenuClick(info, tab, { openDashboard: open });
  });
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function reasonOf(error: unknown): string {
  return asError(error).message;
}

/**
 * Registers the item on each call, one registration after the other, so two never overlap; a
 * failed one is logged as a warning and the next still runs.
 */
function serialRegistration(
  menus: MenusApi,
  locale: () => Promise<Locale>,
  lastError: LastErrorReader,
): () => void {
  let last: Promise<void> = Promise.resolve();
  return () => {
    last = last
      .then(async () => {
        await registerSaveLinkMenu(menus, await locale(), lastError);
      })
      .catch((error: unknown) => {
        logger.warn('The save-as-link menu could not be created.', { reason: reasonOf(error) });
      });
  };
}

/** The refusal runtime.lastError shows in the callback, or null; a reader that throws is one. */
function refusalOf(lastError: LastErrorReader): Error | null {
  try {
    const refusal = lastError() ?? null;
    return refusal === null ? null : new Error(refusal.message ?? 'The menu item was not created.');
  } catch (error: unknown) {
    return asError(error);
  }
}

/**
 * Creates the item and settles once the browser calls back: a refusal it reads rejects. A create
 * that throws rejects at once, and an answer that does not come within CREATE_TIMEOUT_MS rejects
 * then, so the registration always ends (code review L4).
 */
function createItem(menus: MenusApi, item: SaveLinkItem, lastError: LastErrorReader) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`The browser did not answer within ${CREATE_TIMEOUT_MS} ms.`));
    }, CREATE_TIMEOUT_MS);
    const settle = (error: Error | null): void => {
      clearTimeout(timer);
      if (error === null) {
        resolve();
      } else {
        reject(error);
      }
    };
    try {
      menus.create(item, () => {
        settle(refusalOf(lastError));
      });
    } catch (error: unknown) {
      settle(asError(error));
    }
  });
}

/** Replaces every item of this extension with the one save item, titled in `locale`. */
export async function registerSaveLinkMenu(
  menus: MenusApi,
  locale: Locale,
  lastError: LastErrorReader = runtimeLastError,
): Promise<void> {
  await menus.removeAll();
  const title = createTranslator(locale)('contextMenu.saveLink');
  await createItem(menus, { id: SAVE_LINK_MENU_ID, title, contexts: ['page', 'link'] }, lastError);
}

/** Keeps the clicked link (or page) as capture.pending and opens #/capture. */
export async function handleMenuClick(
  info: MenuClickInfo,
  tab: { readonly title?: string } | undefined,
  deps: MenuClickDeps,
): Promise<Result<void, MessageKey>> {
  if (info.menuItemId !== SAVE_LINK_MENU_ID) {
    return err('errors.messaging.unsupported');
  }
  const onLink = info.linkUrl !== undefined;
  const saved = await savePendingCapture(
    deps,
    onLink ? info.linkUrl : info.pageUrl,
    onLink ? undefined : tab?.title,
  );
  if (!saved.success) {
    return saved;
  }
  await deps.openDashboard(CAPTURE_ROUTE);
  return ok(undefined);
}
