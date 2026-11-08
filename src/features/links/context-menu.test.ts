// T7.18 (FR-17, D40): "Save as a link to a repository..." on pages and on links. It is registered
// idempotently (removeAll, then create) in the extension's language; a click saves the link URL
// or the page URL and tab title as capture.pending and opens the dashboard at #/capture, with a
// fresh visit mark (code review M5: a dashboard tab already there reads the new capture). A
// forbidden URL is never saved, and nothing opens.
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { fixedClock } from '@/shared/time/clock';
import { CAPTURE_PENDING_KEY } from './capture';
import {
  SAVE_LINK_MENU_ID,
  handleMenuClick,
  listenForSaveLinkMenu,
  registerSaveLinkMenu,
  type ListeningMenusApi,
  type MenuClickInfo,
  type MenusApi,
} from './context-menu';

function fakeMenus() {
  let seen: readonly string[] = [];
  const menus: MenusApi = {
    removeAll: vi.fn(() => {
      seen = [...seen, 'removeAll'];
      return Promise.resolve();
    }),
    create: vi.fn((properties: { readonly id: string }) => {
      seen = [...seen, `create:${properties.id}`];
    }),
  };
  return { menus, calls: () => seen };
}

/** Security review M2: the pending capture lives in storage.session. */
async function pending(): Promise<unknown> {
  return (await fakeBrowser.storage.session.get(CAPTURE_PENDING_KEY))[CAPTURE_PENDING_KEY];
}

describe('registerSaveLinkMenu', () => {
  it('removes every item, then creates one for pages and links in the given language', async () => {
    const { menus, calls } = fakeMenus();

    await registerSaveLinkMenu(menus, 'he');
    await registerSaveLinkMenu(menus, 'en');

    expect(calls()).toEqual([
      'removeAll',
      `create:${SAVE_LINK_MENU_ID}`,
      'removeAll',
      `create:${SAVE_LINK_MENU_ID}`,
    ]);
    expect(menus.create).toHaveBeenNthCalledWith(1, {
      id: SAVE_LINK_MENU_ID,
      title: 'שמירה כקישור לריפו…',
      contexts: ['page', 'link'],
    });
    expect(menus.create).toHaveBeenLastCalledWith({
      id: SAVE_LINK_MENU_ID,
      title: 'Save as a link to a repository…',
      contexts: ['page', 'link'],
    });
  });
});

describe('listenForSaveLinkMenu', () => {
  function listeningMenus() {
    const { menus, calls } = fakeMenus();
    let clicked: ((info: MenuClickInfo, tab?: { readonly title?: string }) => void) | null = null;
    const withClicks: ListeningMenusApi = {
      ...menus,
      onClicked: {
        addListener: (listener) => {
          clicked = listener;
        },
      },
    };
    return { menus: withClicks, calls, click: () => clicked };
  }

  it('registers the item on install and on startup, in the stored language', async () => {
    const { menus, calls } = listeningMenus();
    listenForSaveLinkMenu({ menus, locale: () => Promise.resolve('en'), openDashboard: vi.fn() });

    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await fakeBrowser.runtime.onStartup.trigger();
    await vi.waitFor(() => {
      expect(calls()).toHaveLength(4);
    });
    expect(menus.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Save as a link to a repository…' }),
    );
  });

  it('handles a click on the item', async () => {
    const { menus, click } = listeningMenus();
    const openDashboard = vi.fn(() => Promise.resolve());
    listenForSaveLinkMenu({ menus, locale: () => Promise.resolve('he'), openDashboard });

    click()?.({ menuItemId: SAVE_LINK_MENU_ID, pageUrl: 'https://example.test/a' }, { title: 'A' });

    await vi.waitFor(() => {
      expect(openDashboard).toHaveBeenCalledWith('#/capture');
    });
  });
});

describe('handleMenuClick', () => {
  const open = () => vi.fn(() => Promise.resolve());
  const NOW = Date.parse('2026-11-08T10:00:00Z');

  it('saves the clicked link, not the page, and opens #/capture', async () => {
    const openDashboard = open();

    const done = await handleMenuClick(
      {
        menuItemId: SAVE_LINK_MENU_ID,
        linkUrl: 'https://drive.example.test/doc',
        pageUrl: 'https://chat.example.test/c/1',
      },
      { title: 'The chat' },
      { openDashboard, clock: fixedClock(NOW) },
    );

    expect(done).toEqual({ success: true, data: undefined });
    expect(await pending()).toMatchObject({
      url: 'https://drive.example.test/doc',
      title: 'drive.example.test',
    });
    expect(openDashboard).toHaveBeenCalledWith('#/capture');
  });

  // Code review M5: a second capture opens a new hash, even on a tab still at the first one; L-C:
  // openDashboard adds the mark for #/capture (open-dashboard.test.ts), so the menu asks plainly.
  it('opens #/capture for every capture, leaving the visit mark to openDashboard', async () => {
    const openDashboard = open();
    const info = { menuItemId: SAVE_LINK_MENU_ID, pageUrl: 'https://example.test/b' };

    await handleMenuClick(info, undefined, { openDashboard, clock: fixedClock(NOW) });
    await handleMenuClick(info, undefined, { openDashboard, clock: fixedClock(NOW + 5000) });

    expect(openDashboard.mock.calls).toEqual([['#/capture'], ['#/capture']]);
  });

  it('saves the page URL and the tab title for a click on a page', async () => {
    await handleMenuClick(
      { menuItemId: SAVE_LINK_MENU_ID, pageUrl: 'https://chat.example.test/c/1' },
      { title: 'Deep research' },
      { openDashboard: open() },
    );

    expect(await pending()).toMatchObject({
      url: 'https://chat.example.test/c/1',
      title: 'Deep research',
    });
  });

  it('saves nothing and opens nothing for a forbidden URL or another menu item', async () => {
    const openDashboard = open();

    expect(
      await handleMenuClick(
        { menuItemId: SAVE_LINK_MENU_ID, pageUrl: 'chrome://settings' },
        { title: 'Settings' },
        { openDashboard },
      ),
    ).toEqual({ success: false, error: 'errors.capture.scheme' });
    expect(
      await handleMenuClick({ menuItemId: 'other', pageUrl: 'https://example.test/' }, undefined, {
        openDashboard,
      }),
    ).toEqual({ success: false, error: 'errors.messaging.unsupported' });
    expect(await pending()).toBeUndefined();
    expect(openDashboard).not.toHaveBeenCalled();
  });
});
