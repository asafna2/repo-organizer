// The dashboard's routes of the settings: the page, and the page at its tags, which the tags'
// shelf's "Manage the tags" opens (round 29), so the tags are in view without a scroll past the
// other sections. Both are the settings page; the header leads back to the library from either.

export const SETTINGS_ROUTE = '/settings';
/** The settings, their tags' heading focused at the top of the screen. */
export const SETTINGS_TAGS_ROUTE = '/settings/tags';

export function isSettingsRoute(route: string): boolean {
  return route === SETTINGS_ROUTE || route === SETTINGS_TAGS_ROUTE;
}
