// The context menu item of FR-17 (T7.18, D40). Stub: specified by context-menu.test.ts.
import type { MessageKey } from '@/shared/i18n/en';
import type { Locale } from '@/shared/i18n/locale';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { err, type Result } from '@/shared/result';
import type { CaptureDeps } from './capture';

export const SAVE_LINK_MENU_ID = 'save-as-link';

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

export const registerSaveLinkMenu: (menus: MenusApi, locale: Locale) => Promise<void> = () =>
  Promise.resolve();
export const handleMenuClick: (
  info: MenuClickInfo,
  tab: { readonly title?: string } | undefined,
  deps: MenuClickDeps,
) => Promise<Result<void, MessageKey>> = () => Promise.resolve(err('errors.messaging.unsupported'));
