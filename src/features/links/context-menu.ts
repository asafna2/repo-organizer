// The context menu item of FR-17 (T7.18, D40): "Save as a link to a repository..." on pages and on
// links. Registration is idempotent (removeAll, then create), so runtime.onInstalled and
// runtime.onStartup can both run it (A38), and the title follows the extension's language. A
// click reaches the background with the clicked link, or the page and its tab title, under the
// activeTab grant the click gives (A37): the URL is validated, kept as capture.pending
// (capture.ts) and the dashboard opens at #/capture. A forbidden URL is never kept. Code review
// M5: the route carries a fresh visit mark, so a dashboard tab still at an earlier capture reads
// the new one.
import { browser } from 'wxt/browser';
import { createSettingsStore } from '@/features/settings/settings-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Locale } from '@/shared/i18n/locale';
import { createTranslator } from '@/shared/i18n/translate';
import { logger } from '@/shared/logger';
import { openDashboard, type DashboardRoute } from '@/shared/navigation/open-dashboard';
import { freshRoute } from '@/shared/navigation/visit';
import { err, ok, type Result } from '@/shared/result';
import { systemClock } from '@/shared/time/clock';
import { savePendingCapture, type CaptureDeps } from './capture';

export const SAVE_LINK_MENU_ID = 'save-as-link';
const CAPTURE_ROUTE: DashboardRoute = '#/capture';

/** The part of `browser.contextMenus` (Firefox: `menus`) the item uses. */
export interface MenusApi {
  readonly removeAll: () => Promise<void>;
  readonly create: (properties: {
    readonly id: string;
    readonly title: string;
    readonly contexts: readonly ('page' | 'link')[];
  }) => unknown;
}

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
  const locale = deps.locale ?? storedLocale;
  const open = deps.openDashboard ?? openDashboard;
  const register = (): void => {
    void locale()
      .then((current) => registerSaveLinkMenu(menus, current))
      .catch(() => {
        logger.warn('The save-as-link menu could not be created.');
      });
  };
  browser.runtime.onInstalled.addListener(register);
  browser.runtime.onStartup.addListener(register);
  menus.onClicked.addListener((info, tab) => {
    void handleMenuClick(info, tab, { openDashboard: open });
  });
}

/** Replaces every item of this extension with the one save item, titled in `locale`. */
export async function registerSaveLinkMenu(menus: MenusApi, locale: Locale): Promise<void> {
  await menus.removeAll();
  menus.create({
    id: SAVE_LINK_MENU_ID,
    title: createTranslator(locale)('contextMenu.saveLink'),
    contexts: ['page', 'link'],
  });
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
  await deps.openDashboard(freshRoute(CAPTURE_ROUTE, (deps.clock ?? systemClock).now()));
  return ok(undefined);
}
