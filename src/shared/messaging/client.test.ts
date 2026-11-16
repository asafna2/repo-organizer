import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { ok } from '@/shared/result';
import { answerOfEarly, checkEarly, sendMessage } from './client';
import type { RequestPayload, SenderInfo } from './protocol';
import { createMessageRouter } from './router';

const DASHBOARD: SenderInfo = {
  id: fakeBrowser.runtime.id,
  url: fakeBrowser.runtime.getURL('/dashboard.html'),
};

/** Plays the background: answers every message with `response`. */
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

describe('sendMessage', () => {
  it('sends { type, payload } and returns the validated data', async () => {
    const seen = answerWith({ success: true, data: { accepted: true } });

    const response = await sendMessage('sync/start', { mode: 'incremental' });

    expect(response).toEqual({ success: true, data: { accepted: true } });
    expect(seen).toHaveBeenCalledWith({ type: 'sync/start', payload: { mode: 'incremental' } });
  });

  it('refuses an invalid payload before sending anything', async () => {
    const seen = answerWith({ success: true, data: { accepted: true } });
    const invalid = { mode: 'everything' } as unknown as RequestPayload<'sync/start'>;

    expect(await sendMessage('sync/start', invalid)).toEqual({
      success: false,
      error: 'errors.messaging.invalid',
    });
    expect(seen).not.toHaveBeenCalled();
  });

  it('reports an unavailable background when nobody answers', async () => {
    expect(await sendMessage('sync/cancel', {})).toEqual({
      success: false,
      error: 'errors.messaging.unavailable',
    });
  });

  it.each([
    ['data of the wrong shape', { success: true, data: { accepted: 'yes' } }],
    ['no answer at all', undefined],
    ['a bare string', 'ok'],
    ['a failure without an error', { success: false }],
  ])('rejects a response with %s', async (_label, response) => {
    answerWith(response);

    expect(await sendMessage('sync/cancel', {})).toEqual({
      success: false,
      error: 'errors.messaging.failed',
    });
  });

  it('passes a known error key through and replaces anything else', async () => {
    answerWith({ success: false, error: 'errors.github.network' });
    expect(await sendMessage('sync/cancel', {})).toEqual({
      success: false,
      error: 'errors.github.network',
    });

    fakeBrowser.reset();
    answerWith({ success: false, error: 'Raw text from somewhere' });
    expect(await sendMessage('sync/cancel', {})).toEqual({
      success: false,
      error: 'errors.messaging.failed',
    });
  });

  // Perf (2026-11-12): an ask sent early and raw (early-request.ts) gets the same checks.
  it('checks the answer of an early ask with the same rules', async () => {
    const tab = { url: 'https://example.com/', title: 'Example', source: 'tab', stripped: false };
    const delivered = (answer: unknown) => Promise.resolve({ delivered: true as const, answer });

    expect(
      await answerOfEarly('capture/activeTab', delivered({ success: true, data: tab })),
    ).toEqual({ success: true, data: tab });
    expect(
      await answerOfEarly('capture/activeTab', delivered({ success: true, data: { url: 1 } })),
    ).toEqual({ success: false, error: 'errors.messaging.failed' });
    expect(
      await answerOfEarly(
        'capture/activeTab',
        delivered({ success: false, error: 'errors.capture.scheme' }),
      ),
    ).toEqual({ success: false, error: 'errors.capture.scheme' });
    expect(
      await answerOfEarly('capture/activeTab', Promise.resolve({ delivered: false as const })),
    ).toEqual({ success: false, error: 'errors.messaging.unavailable' });
  });

  // Code review P-M2: an answer that came before the page drew is checked at once, the same way.
  it('checks an early answer that already came at once, with the same rules', () => {
    const tab = { url: 'https://example.com/', title: 'Example', source: 'tab', stripped: false };

    expect(
      checkEarly('capture/activeTab', { delivered: true, answer: { success: true, data: tab } }),
    ).toEqual({ success: true, data: tab });
    expect(
      checkEarly('capture/activeTab', { delivered: true, answer: { success: true, data: {} } }),
    ).toEqual({ success: false, error: 'errors.messaging.failed' });
    expect(checkEarly('capture/activeTab', { delivered: false })).toEqual({
      success: false,
      error: 'errors.messaging.unavailable',
    });
  });

  it('round-trips through the real router', async () => {
    const router = createMessageRouter({
      handlers: {
        'sync/start': (payload) => Promise.resolve(ok({ accepted: payload.mode === 'full' })),
      },
    });
    fakeBrowser.runtime.onMessage.addListener(
      (message: unknown, _sender: unknown, sendResponse: (answer: unknown) => void) => {
        void router.handle(message, DASHBOARD).then(sendResponse);
        return true;
      },
    );

    expect(await sendMessage('sync/start', { mode: 'full' })).toEqual({
      success: true,
      data: { accepted: true },
    });
  });
});
