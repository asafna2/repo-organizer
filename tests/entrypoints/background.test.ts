// The service worker's wiring (PRD 3.1, 3.6): every listener is added synchronously on each start,
// as MV3 requires, and the follow-up reminders are registered once, next to the sync scheduler
// (T5.05). The real modules run; registerFollowUpReminders is only wrapped in a spy to count its
// calls. Entrypoints are left out of the coverage (D7), so this checks what main() registers. It
// lives here, not next to background.ts: WXT takes every file in src/entrypoints for an entrypoint.
// Phase 7: the fake browser has no contextMenus, so the test gives it one that records listeners.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import background from '../../src/entrypoints/background';
import {
  ALARM_CHECK,
  CHECK_PERIOD_MINUTES,
  registerFollowUpReminders,
} from '../../src/features/follow-ups/reminder-scheduler';
import type { SenderInfo } from '../../src/shared/messaging/protocol';
import { DASHBOARD_SENDER, githubSender } from '../support/inject';

/** The fake browser types a full MessageSender; the router reads the SenderInfo part of it. */
type MessageSender = Parameters<typeof fakeBrowser.runtime.onMessage.trigger>[1];
const asSender = (sender: SenderInfo) => sender as MessageSender;

vi.mock(import('../../src/features/follow-ups/reminder-scheduler'), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, registerFollowUpReminders: vi.fn(actual.registerFollowUpReminders) };
});

let menuClicks: readonly unknown[] = [];

beforeEach(() => {
  menuClicks = [];
  vi.spyOn(fakeBrowser.contextMenus.onClicked, 'addListener').mockImplementation((listener) => {
    menuClicks = [...menuClicks, listener];
  });
  vi.spyOn(fakeBrowser.contextMenus, 'removeAll').mockResolvedValue(undefined);
  // The browser calls back once the item is made; the registration waits for it.
  vi.spyOn(fakeBrowser.contextMenus, 'create').mockImplementation((_properties, onCreated) => {
    onCreated?.();
    return 'save-as-link';
  });
});

describe('the background service worker', () => {
  it('registers the follow-up reminders once and synchronously, and they ensure their alarms', async () => {
    background.main();

    expect(registerFollowUpReminders).toHaveBeenCalledOnce();
    const [result] = vi.mocked(registerFollowUpReminders).mock.results;
    if (result?.type !== 'return') {
      throw new Error('registerFollowUpReminders did not return a scheduler.');
    }
    await result.value.idle();
    expect(await fakeBrowser.alarms.get(ALARM_CHECK)).toMatchObject({
      periodInMinutes: CHECK_PERIOD_MINUTES,
    });
  });

  it('limits storage.local to trusted contexts at every start (security review L1)', async () => {
    const setAccessLevel = vi
      .spyOn(fakeBrowser.storage.local, 'setAccessLevel')
      .mockResolvedValue(undefined);

    background.main();

    await vi.waitFor(() => {
      expect(setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' });
    });
  });

  // T7.17 (D12): the toolbar icon opens the popup (action.default_popup), so the background no
  // longer opens the dashboard on a click; with a popup set, onClicked would never fire anyway.
  it('leaves the toolbar icon to the popup: no action.onClicked listener (T7.17)', () => {
    const addListener = vi.spyOn(fakeBrowser.action.onClicked, 'addListener');

    background.main();

    expect(addListener).not.toHaveBeenCalled();
  });

  it('listens for the save-as-link menu once and creates it on install (P7)', async () => {
    background.main();

    expect(menuClicks).toHaveLength(1);
    await fakeBrowser.runtime.onInstalled.trigger({ reason: 'install' });
    await vi.waitFor(() => {
      expect(fakeBrowser.contextMenus.create).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'save-as-link', contexts: ['page', 'link'] }),
        expect.any(Function),
      );
    });
  });

  it('answers the content script on github.com (P7)', async () => {
    background.main();
    const sendResponse = vi.fn();

    const returned: unknown = await fakeBrowser.runtime.onMessage.trigger(
      { type: 'tags/search', payload: { query: '' } },
      asSender(githubSender('/example-user?tab=stars')),
      sendResponse,
    );

    expect(returned).toEqual([true]);

    await vi.waitFor(() => {
      expect(sendResponse).toHaveBeenCalledWith({ success: true, data: { tags: [] } });
    });
  });

  it('gives each github.com tab a budget of 20 writes a minute (security review M3)', async () => {
    background.main();
    const create = async (index: number, tabId: number): Promise<unknown> => {
      const sendResponse = vi.fn();
      const returned: unknown = await fakeBrowser.runtime.onMessage.trigger(
        { type: 'tags/create', payload: { name: `tag-${String(index)}` } },
        asSender(githubSender('/example-user?tab=stars', tabId)),
        sendResponse,
      );
      expect(returned).toEqual([true]);
      await vi.waitFor(() => {
        expect(sendResponse).toHaveBeenCalledOnce();
      });
      return sendResponse.mock.calls[0]?.[0];
    };
    let answers: readonly unknown[] = [];
    for (let index = 0; index < 21; index += 1) {
      answers = [...answers, await create(index, 5)];
    }

    expect(answers.slice(0, 20).every((answer) => (answer as { success: boolean }).success)).toBe(
      true,
    );
    expect(answers[20]).toEqual({ success: false, error: 'errors.inject.busy' });
    expect(await create(21, 6)).toMatchObject({ success: true });
  });

  it('answers the owner import messages of the dashboard only (T7.23, security review M3)', async () => {
    background.main();
    const fromDashboard = vi.fn();
    const fromPage = vi.fn();
    const message = { type: 'owner/importStatus', payload: { login: 'example-org' } };

    const returned: unknown = await fakeBrowser.runtime.onMessage.trigger(
      message,
      asSender(DASHBOARD_SENDER),
      fromDashboard,
    );
    const refused: unknown = await fakeBrowser.runtime.onMessage.trigger(
      message,
      asSender(githubSender('/orgs/example-org/repositories')),
      fromPage,
    );

    expect([returned, refused]).toEqual([[true], [true]]);
    await vi.waitFor(() => {
      expect(fromDashboard).toHaveBeenCalledWith({ success: true, data: { status: null } });
      expect(fromPage).toHaveBeenCalledWith({
        success: false,
        error: 'errors.messaging.forbidden',
      });
    });
  });

  it('lets the import:resume alarm go at startup when no import waits (T7.23)', async () => {
    await fakeBrowser.alarms.create('import:resume', { periodInMinutes: 1 });
    background.main();

    await fakeBrowser.runtime.onStartup.trigger();

    await vi.waitFor(async () => {
      expect(await fakeBrowser.alarms.get('import:resume')).toBeUndefined();
    });
  });
});
