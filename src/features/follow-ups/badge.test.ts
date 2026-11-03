import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { BADGE_COLORS, badgeText, showDueBadge, type BadgeApi } from './badge';

describe('badgeText', () => {
  it('is empty at zero, the count up to 99, and 99+ above', () => {
    expect(badgeText(0)).toBe('');
    expect(badgeText(-3)).toBe('');
    expect(badgeText(1)).toBe('1');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
  });
});

describe('showDueBadge (PRD 3.6)', () => {
  it('shows the number of due items on the icon, white on the danger fill', async () => {
    await showDueBadge(3, fakeBrowser.action);

    expect(await fakeBrowser.action.getBadgeText({})).toBe('3');
    expect(await fakeBrowser.action.getBadgeBackgroundColor({})).toEqual([212, 42, 24, 255]);
    expect(await fakeBrowser.action.getBadgeTextColor({})).toBe(BADGE_COLORS.text);
    expect(BADGE_COLORS).toEqual({ background: '#D42A18', text: '#FFFFFF' });
  });

  it('clears the badge when nothing is due', async () => {
    await showDueBadge(4, fakeBrowser.action);
    await showDueBadge(0, fakeBrowser.action);

    expect(await fakeBrowser.action.getBadgeText({})).toBe('');
  });

  it('works where the browser cannot color the badge text', async () => {
    const api: BadgeApi = {
      setBadgeText: (details) => fakeBrowser.action.setBadgeText(details),
      setBadgeBackgroundColor: (details) => fakeBrowser.action.setBadgeBackgroundColor(details),
    };

    await showDueBadge(120, api);

    expect(await fakeBrowser.action.getBadgeText({})).toBe('99+');
  });
});

describe('showDueBadge on the browser action', () => {
  it('uses browser.action when no API is passed', async () => {
    await showDueBadge(2);

    expect(await fakeBrowser.action.getBadgeText({})).toBe('2');
    expect(await fakeBrowser.action.getBadgeTextColor({})).toBe(BADGE_COLORS.text);
  });
});
