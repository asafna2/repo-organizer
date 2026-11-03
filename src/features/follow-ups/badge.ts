// The due count on the extension icon (PRD 3.6, D18).
export const BADGE_MAX = 99;

/** The Catalog danger fill with white text (D50). */
export const BADGE_COLORS = { background: '#D42A18', text: '#FFFFFF' } as const;

/** The part of `browser.action` the badge uses; `setBadgeTextColor` is missing in old browsers. */
export interface BadgeApi {
  setBadgeText(details: { text: string }): Promise<void>;
  setBadgeBackgroundColor(details: { color: string }): Promise<void>;
  setBadgeTextColor?(details: { color: string }): Promise<void>;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const badgeText: (count: number) => string = notImplemented;

export const showDueBadge: (count: number, api?: BadgeApi) => Promise<void> = notImplemented;
