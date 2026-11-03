// T7.17, T7.18 (FR-17, D40): the popup and the `#/capture` route read the tab to save through the
// background only. A context menu click leaves `capture.pending` for two minutes and the first
// read takes it; otherwise the active tab is read under the activeTab grant. Without the grant
// (no URL) or with a scheme that is not http or https nothing can be saved.
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { manualClock } from '@/shared/time/clock';
import { DASHBOARD_SENDER, appRouter, ask, githubSender } from '../../../tests/support/inject';
import {
  CAPTURE_PENDING_KEY,
  CAPTURE_TTL_MS,
  createCaptureHandlers,
  savePendingCapture,
  takePendingCapture,
  toCapture,
  type ActiveTabQuery,
} from './capture';

const NOW = Date.parse('2026-11-03T10:00:00Z');

function tabs(tab: { url?: string; title?: string } | null): ActiveTabQuery {
  return vi.fn<ActiveTabQuery>(() => Promise.resolve(tab === null ? [] : [tab]));
}

describe('toCapture', () => {
  it('normalizes the URL and cleans the title', () => {
    expect(toCapture('https://docs.example.test/d/1 ', '  Plan\n  v2 ')).toEqual({
      success: true,
      data: { url: 'https://docs.example.test/d/1', title: 'Plan v2' },
    });
  });

  it('cuts a long title to 200 characters and names an untitled page by its host', () => {
    const long = toCapture('https://example.test/a', 'x'.repeat(250));
    expect(long.success && long.data.title.length).toBe(200);
    expect(toCapture('https://example.test/a', undefined)).toMatchObject({
      data: { title: 'example.test' },
    });
  });

  it.each([
    [undefined, 'errors.capture.noTab'],
    ['chrome://settings', 'errors.capture.scheme'],
    ['about:blank', 'errors.capture.scheme'],
    ['file:///home/example/notes.txt', 'errors.capture.scheme'],
    ['chrome-extension://abc/dashboard.html', 'errors.capture.scheme'],
    ['javascript:alert(1)', 'errors.capture.scheme'],
    ['https://user:pw@example.test/', 'errors.capture.invalid'],
    ['https://example.test/' + 'x'.repeat(2100), 'errors.capture.invalid'],
  ])('refuses %s', (url, error) => {
    expect(toCapture(url, 'Title')).toEqual({ success: false, error });
  });
});

describe('capture.pending', () => {
  it('keeps a valid capture for two minutes and gives it once', async () => {
    const clock = manualClock(NOW);
    await savePendingCapture({ clock }, 'https://drive.example.test/doc', 'Doc');

    expect((await fakeBrowser.storage.local.get(CAPTURE_PENDING_KEY))[CAPTURE_PENDING_KEY]).toEqual(
      {
        url: 'https://drive.example.test/doc',
        title: 'Doc',
        expiresAt: NOW + CAPTURE_TTL_MS,
      },
    );
    expect(await takePendingCapture({ clock })).toEqual({
      url: 'https://drive.example.test/doc',
      title: 'Doc',
    });
    expect(await takePendingCapture({ clock })).toBeNull();
  });

  it('drops an expired or broken capture on read', async () => {
    const clock = manualClock(NOW);
    await savePendingCapture({ clock }, 'https://drive.example.test/doc', 'Doc');
    clock.advance(CAPTURE_TTL_MS + 1);

    expect(await takePendingCapture({ clock })).toBeNull();
    expect(await fakeBrowser.storage.local.get(CAPTURE_PENDING_KEY)).toEqual({});
    await fakeBrowser.storage.local.set({ [CAPTURE_PENDING_KEY]: { url: 'javascript:x' } });
    expect(await takePendingCapture({ clock })).toBeNull();
  });

  it('never stores a forbidden URL', async () => {
    expect(await savePendingCapture({}, 'chrome://settings', 'Settings')).toEqual({
      success: false,
      error: 'errors.capture.scheme',
    });
    expect(await fakeBrowser.storage.local.get(CAPTURE_PENDING_KEY)).toEqual({});
  });
});

describe('capture/activeTab', () => {
  it('gives the pending capture first, then the active tab', async () => {
    const clock = manualClock(NOW);
    const query = tabs({ url: 'https://chat.example.test/c/9', title: 'Research chat' });
    const router = appRouter(createCaptureHandlers({ clock, activeTabs: query }));
    await savePendingCapture({ clock }, 'https://drive.example.test/doc', 'Doc');

    expect(await ask(router, DASHBOARD_SENDER, 'capture/activeTab', {})).toEqual({
      success: true,
      data: { url: 'https://drive.example.test/doc', title: 'Doc', source: 'pending' },
    });
    expect(await ask(router, DASHBOARD_SENDER, 'capture/activeTab', {})).toEqual({
      success: true,
      data: { url: 'https://chat.example.test/c/9', title: 'Research chat', source: 'tab' },
    });
    expect(query).toHaveBeenLastCalledWith({ active: true, lastFocusedWindow: true });
  });

  it.each([
    ['no tab', null, 'errors.capture.noTab'],
    ['a tab without the grant', { title: 'Hidden' }, 'errors.capture.noTab'],
    ['a browser page', { url: 'chrome://newtab', title: 'New tab' }, 'errors.capture.scheme'],
  ])('refuses %s', async (_label, tab, error) => {
    const router = appRouter(createCaptureHandlers({ activeTabs: tabs(tab) }));

    expect(await ask(router, DASHBOARD_SENDER, 'capture/activeTab', {})).toEqual({
      success: false,
      error,
    });
  });

  it('never answers a content script', async () => {
    const query = tabs({ url: 'https://example.test/', title: 'x' });
    const router = appRouter(createCaptureHandlers({ activeTabs: query }));

    expect(
      await ask(router, githubSender('/example-org/toolkit'), 'capture/activeTab', {}),
    ).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
    expect(query).not.toHaveBeenCalled();
  });
});
