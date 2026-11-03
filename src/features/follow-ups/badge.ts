// The due count on the extension icon (PRD 3.6, D18): the number of open follow-ups whose time has
// come, white on the Catalog danger fill, and nothing at zero. Without the notifications
// permission it is the only reminder, so it never depends on that permission.
import { browser } from 'wxt/browser';

export const BADGE_MAX = 99;

/** The Catalog danger fill with white text (D50). */
export const BADGE_COLORS = { background: '#D42A18', text: '#FFFFFF' } as const;

/** The part of `browser.action` the badge uses; `setBadgeTextColor` is missing in old browsers. */
export interface BadgeApi {
  setBadgeText(details: { text: string }): Promise<void>;
  setBadgeBackgroundColor(details: { color: string }): Promise<void>;
  setBadgeTextColor?(details: { color: string }): Promise<void>;
}

/** Empty at zero, the count up to 99, then `99+`. */
export function badgeText(count: number): string {
  if (count <= 0) {
    return '';
  }
  return count > BADGE_MAX ? `${String(BADGE_MAX)}+` : String(count);
}

function browserBadge(): BadgeApi {
  const { action } = browser;
  const colorText = typeof action.setBadgeTextColor === 'function';
  return {
    setBadgeText: (details) => action.setBadgeText(details),
    setBadgeBackgroundColor: (details) => action.setBadgeBackgroundColor(details),
    ...(colorText ? { setBadgeTextColor: (details) => action.setBadgeTextColor(details) } : {}),
  };
}

/** Shows `count` on the icon, or clears the badge at zero. */
export async function showDueBadge(count: number, api: BadgeApi = browserBadge()): Promise<void> {
  const text = badgeText(count);
  await api.setBadgeText({ text });
  if (text === '') {
    return;
  }
  await api.setBadgeBackgroundColor({ color: BADGE_COLORS.background });
  await api.setBadgeTextColor?.({ color: BADGE_COLORS.text });
}
