import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { sendEarly } from './early-request';

// Perf (2026-11-12, the user's report of a slow popup): the popup asks the background for its tab
// while its own code still loads, so a stopped service worker starts in the meantime. The ask is
// raw (the protocol's schemas load with the rest of the page), and its answer is checked once
// they are there (client.ts answerOfEarly); it never rejects, so nothing goes unhandled meanwhile.

function answerWith(response: unknown) {
  const seen = vi.fn<(message: unknown) => void>();
  fakeBrowser.runtime.onMessage.addListener(
    (message: unknown, _sender: unknown, sendResponse: (answer: unknown) => void) => {
      seen(message);
      sendResponse(response);
      return true;
    },
  );
  return seen;
}

describe('sendEarly', () => {
  it('sends { type, payload } as it is and gives the raw answer', async () => {
    const seen = answerWith({ success: true, data: { accepted: true } });

    expect(await sendEarly('sync/cancel', {})).toEqual({
      delivered: true,
      answer: { success: true, data: { accepted: true } },
    });
    expect(seen).toHaveBeenCalledWith({ type: 'sync/cancel', payload: {} });
  });

  it('never rejects: no background to answer is an answer not delivered', async () => {
    expect(await sendEarly('sync/cancel', {})).toEqual({ delivered: false });
  });

  it('never throws: a send that throws at once is an answer not delivered', async () => {
    vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockImplementation(() => {
      throw new Error('Extension context invalidated.');
    });

    expect(await sendEarly('sync/cancel', {})).toEqual({ delivered: false });
  });
});
