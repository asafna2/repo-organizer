import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { messageDefinitions } from '@/shared/messaging/protocol';
import { askTabEarly } from './early-tab';

// Perf (2026-11-12, the user's report of a slow popup, often with a stopped service worker): the
// popup's first script asks for the tab before the rest of the popup loads. The ask is the same
// `capture/activeTab` the popup sent before, with a payload the protocol takes, so the background
// checks the sender and answers exactly as it did.

describe('askTabEarly', () => {
  it('asks the background for the tab, with a payload the protocol takes', async () => {
    const seen = vi.fn<(message: unknown) => void>();
    fakeBrowser.runtime.onMessage.addListener(
      (message: unknown, _sender: unknown, sendResponse: (answer: unknown) => void) => {
        seen(message);
        sendResponse({ success: false, error: 'errors.capture.noTab' });
        return true;
      },
    );

    expect(await askTabEarly()).toEqual({
      delivered: true,
      answer: { success: false, error: 'errors.capture.noTab' },
    });
    expect(seen).toHaveBeenCalledOnce();
    const [message] = seen.mock.calls[0] ?? [];
    const { type, payload } = message as { type: 'capture/activeTab'; payload: unknown };
    expect(type).toBe('capture/activeTab');
    expect(messageDefinitions[type].request.safeParse(payload).success).toBe(true);
  });
});
