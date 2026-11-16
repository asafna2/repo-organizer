// PRD 3.2: the content script's sender checks a payload before it leaves and the answer against the
// protocol's response schema, like shared/messaging/client.ts, for the messages a github.com page
// may send; failures come back as an i18n key, never as an exception.
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { RequestPayload } from '@/shared/messaging/protocol';
import { CONTENT_MESSAGE_TYPES, sendContentMessage, type ContentMessageType } from './content-send';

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

describe('the content messages', () => {
  // Security review L-5: the sender's map is built from the types whose senders include the
  // content script, so a type only extension pages may send never leaves a github.com page.
  it('hold only the types a github.com page may send', async () => {
    const seen = answerWith({ success: true, data: {} });

    expect(CONTENT_MESSAGE_TYPES).toContain('annotations/update');
    expect(CONTENT_MESSAGE_TYPES).not.toContain('capture/activeTab');
    const extensionOnly: string = 'capture/activeTab';
    const answer = await sendContentMessage(extensionOnly as ContentMessageType, {});

    expect(answer).toEqual({ success: false, error: 'errors.messaging.unsupported' });
    expect(seen).not.toHaveBeenCalled();
  });
});

describe('sendContentMessage', () => {
  it('sends { type, payload } and returns the validated data', async () => {
    const seen = answerWith({ success: true, data: { opened: true } });

    const answer = await sendContentMessage('dashboard/open', { route: '#/' });

    expect(answer).toEqual({ success: true, data: { opened: true } });
    expect(seen).toHaveBeenCalledWith({ type: 'dashboard/open', payload: { route: '#/' } });
  });

  it('refuses an invalid payload before sending anything', async () => {
    const seen = answerWith({ success: true, data: { recorded: true } });
    const invalid = { surface: 'stars-tab', reason: 'missing-anchor', anchor: 'the URL' };

    const answer = await sendContentMessage(
      'inject/diagnostic',
      invalid as unknown as RequestPayload<'inject/diagnostic'>,
    );

    expect(answer).toEqual({ success: false, error: 'errors.messaging.invalid' });
    expect(seen).not.toHaveBeenCalled();
  });

  it('reports an unavailable background when nobody answers', async () => {
    expect(await sendContentMessage('inject/context', {})).toEqual({
      success: false,
      error: 'errors.messaging.unavailable',
    });
  });

  it('keeps a known error key, such as the budget of the tab', async () => {
    answerWith({ success: false, error: 'errors.inject.busy' });

    expect(
      await sendContentMessage('links/open', { fullName: 'example-org/toolkit', id: 'l1' }),
    ).toEqual({
      success: false,
      error: 'errors.inject.busy',
    });
  });

  // The user's try-out (2026-11-16): a background left from before a rebuild answers in the old
  // shape, so the page and the background are not the same version of the extension.
  it('says the extension must be reloaded when the data has the wrong shape', async () => {
    answerWith({ success: true, data: { opened: 'yes' } });

    expect(await sendContentMessage('dashboard/open', {})).toEqual({
      success: false,
      error: 'errors.messaging.outdated',
    });
  });

  it.each([
    ['an unknown error key', { success: false, error: 'errors.made.up' }],
    ['no answer at all', undefined],
  ])('turns a response with %s into a failure', async (_label, response) => {
    answerWith(response);

    expect(await sendContentMessage('dashboard/open', {})).toEqual({
      success: false,
      error: 'errors.messaging.failed',
    });
  });
});
