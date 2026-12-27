import { describe, expect, it } from 'vitest';
import { isSettingsRoute, SETTINGS_ROUTE, SETTINGS_TAGS_ROUTE } from './settings-routes';

// Round 29: the tags' shelf's "Manage the tags" opens the settings at their tags, on a route of
// its own, which is the settings page as much as `/settings` is.
describe('the routes of the settings', () => {
  it('are the page and the page at its tags', () => {
    expect(SETTINGS_ROUTE).toBe('/settings');
    expect(SETTINGS_TAGS_ROUTE).toBe('/settings/tags');
    expect(isSettingsRoute('/settings')).toBe(true);
    expect(isSettingsRoute('/settings/tags')).toBe(true);
  });

  it('are no other route', () => {
    expect(isSettingsRoute('/')).toBe(false);
    expect(isSettingsRoute('/settings/')).toBe(false);
    expect(isSettingsRoute('/settings/other')).toBe(false);
    expect(isSettingsRoute('/history')).toBe(false);
  });
});
