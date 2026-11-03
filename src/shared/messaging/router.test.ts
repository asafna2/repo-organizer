import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { z } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import { createLogger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import type { Protocol, SenderInfo } from './protocol';
import {
  createMessageRouter,
  createProtocolRouter,
  listenForMessages,
  type Admission,
  type MessageHandler,
} from './router';

const ID = fakeBrowser.runtime.id;
const ORIGIN = fakeBrowser.runtime.getURL('/');
const DASHBOARD: SenderInfo = { id: ID, url: fakeBrowser.runtime.getURL('/dashboard.html') };
const GITHUB_PAGE: SenderInfo = { id: ID, url: 'https://github.com/example-org/toolkit' };

// A protocol with a content-script message, as P7 will add, to cover both sender kinds.
const testProtocol = {
  'notes/count': {
    request: z.strictObject({ fullName: z.string().max(100) }),
    response: z.strictObject({ count: z.number().int() }),
    senders: ['extension-page', 'github-content'],
  },
  'capture/activeTab': {
    request: z.strictObject({}),
    response: z.strictObject({ url: z.string() }),
    senders: ['extension-page'],
  },
} as const satisfies Protocol;

type CountResult = Result<{ count: number }, MessageKey>;

function quietLog() {
  return createLogger({ dev: false });
}

function countHandler(result: CountResult = ok({ count: 3 })) {
  return vi.fn<MessageHandler<typeof testProtocol, 'notes/count'>>(() => Promise.resolve(result));
}

function testRouter(
  handler: MessageHandler<typeof testProtocol, 'notes/count'> = countHandler(),
  log = quietLog(),
) {
  return createProtocolRouter(testProtocol, {
    handlers: { 'notes/count': handler },
    runtimeId: ID,
    extensionOrigin: ORIGIN,
    logger: log,
  });
}

describe('createMessageRouter (the app protocol)', () => {
  it('passes a valid sync/start from the dashboard to its handler and returns the data', async () => {
    const start = vi.fn(() => Promise.resolve(ok({ accepted: true })));
    const router = createMessageRouter({ handlers: { 'sync/start': start }, logger: quietLog() });

    const response = await router.handle(
      { type: 'sync/start', payload: { mode: 'full' } },
      DASHBOARD,
    );

    expect(response).toEqual({ success: true, data: { accepted: true } });
    expect(start).toHaveBeenCalledWith(
      { mode: 'full' },
      { sender: DASHBOARD, senderKind: 'extension-page' },
    );
  });

  it('rejects sync/start from a github.com content script', async () => {
    const start = vi.fn(() => Promise.resolve(ok({ accepted: true })));
    const router = createMessageRouter({ handlers: { 'sync/start': start }, logger: quietLog() });

    const response = await router.handle(
      { type: 'sync/start', payload: { mode: 'full' } },
      GITHUB_PAGE,
    );

    expect(response).toEqual({ success: false, error: 'errors.messaging.forbidden' });
    expect(start).not.toHaveBeenCalled();
  });

  it('answers a known type without a handler as unsupported', async () => {
    const router = createMessageRouter({ handlers: {}, logger: quietLog() });

    expect(await router.handle({ type: 'sync/cancel', payload: {} }, DASHBOARD)).toEqual({
      success: false,
      error: 'errors.messaging.unsupported',
    });
  });
});

describe('createProtocolRouter: rejected messages', () => {
  it.each([
    ['a bare string', 'notes/count'],
    ['an unknown type', { type: 'notes/delete', payload: {} }],
    ['an inherited property name as the type', { type: 'constructor', payload: {} }],
    ['__proto__ as the type', { type: '__proto__', payload: {} }],
    ['a missing payload', { type: 'notes/count' }],
    ['a payload of the wrong shape', { type: 'notes/count', payload: { fullName: 7 } }],
    ['an extra payload key', { type: 'notes/count', payload: { fullName: 'a/b', token: 'x' } }],
    ['an extra envelope key', { type: 'notes/count', payload: { fullName: 'a/b' }, from: 'x' }],
    [
      'a value over its size limit',
      { type: 'notes/count', payload: { fullName: 'x'.repeat(101) } },
    ],
  ])('rejects %s with { success: false } and calls no handler', async (_label, message) => {
    const handler = countHandler();

    expect(await testRouter(handler).handle(message, DASHBOARD)).toEqual({
      success: false,
      error: 'errors.messaging.invalid',
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it.each<[string, SenderInfo]>([
    [
      'another extension',
      { id: 'other-extension', url: 'chrome-extension://other-extension/x.html' },
    ],
    ['a sender without an id', { url: DASHBOARD.url ?? '' }],
    ['a page that is not on github.com', { id: ID, url: 'https://example.test/page' }],
    ['an empty sender', {}],
  ])('rejects a message from %s as forbidden', async (_label, sender) => {
    const handler = countHandler();

    expect(
      await testRouter(handler).handle(
        { type: 'notes/count', payload: { fullName: 'a/b' } },
        sender,
      ),
    ).toEqual({ success: false, error: 'errors.messaging.forbidden' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('rejects an extension-only message from a content script, even on github.com', async () => {
    const capture = vi.fn(() => Promise.resolve(ok({ url: 'https://example.test/' })));
    const router = createProtocolRouter(testProtocol, {
      handlers: { 'capture/activeTab': capture },
      runtimeId: ID,
      extensionOrigin: ORIGIN,
      logger: quietLog(),
    });

    const response = await router.handle({ type: 'capture/activeTab', payload: {} }, GITHUB_PAGE);

    expect(response).toEqual({ success: false, error: 'errors.messaging.forbidden' });
    expect(capture).not.toHaveBeenCalled();
  });

  it('accepts a content-script message from https://github.com/ when the type allows it', async () => {
    const handler = countHandler(ok({ count: 5 }));

    const response = await testRouter(handler).handle(
      { type: 'notes/count', payload: { fullName: 'example-org/toolkit' } },
      GITHUB_PAGE,
    );

    expect(response).toEqual({ success: true, data: { count: 5 } });
    expect(handler).toHaveBeenCalledWith(
      { fullName: 'example-org/toolkit' },
      { sender: GITHUB_PAGE, senderKind: 'github-content' },
    );
  });
});

describe('createProtocolRouter: handler failures', () => {
  const message = { type: 'notes/count', payload: { fullName: 'example-org/private-name' } };

  it('passes the error key of a failed handler through', async () => {
    const handler = countHandler(err('errors.github.network'));

    expect(await testRouter(handler).handle(message, DASHBOARD)).toEqual({
      success: false,
      error: 'errors.github.network',
    });
  });

  it('answers errors.messaging.failed when a handler throws, and logs the type only', async () => {
    const log = quietLog();
    const handler = vi.fn(() => Promise.reject(new Error('boom: example-org/private-name')));

    const response = await testRouter(handler, log).handle(message, DASHBOARD);

    expect(response).toEqual({ success: false, error: 'errors.messaging.failed' });
    expect(log.entries()).toHaveLength(1);
    expect(log.entries()[0]).toMatchObject({ level: 'error', context: { type: 'notes/count' } });
    expect(JSON.stringify(log.entries())).not.toContain('private-name');
  });

  it('answers errors.messaging.failed when a handler returns data of the wrong shape', async () => {
    const log = quietLog();
    const handler = vi.fn(() => Promise.resolve(ok({ count: 1.5 })));

    expect(await testRouter(handler, log).handle(message, DASHBOARD)).toEqual({
      success: false,
      error: 'errors.messaging.failed',
    });
    expect(log.entries()[0]).toMatchObject({ level: 'error', context: { type: 'notes/count' } });
  });
});

// Security review M3: the background admits a content script message only within its tab's
// budget (content-budget.ts); the router asks after the sender and the payload passed.
describe('createProtocolRouter: admission', () => {
  function admittingRouter(admit: Admission, handler = countHandler()) {
    return createProtocolRouter(testProtocol, {
      handlers: { 'notes/count': handler },
      runtimeId: ID,
      extensionOrigin: ORIGIN,
      logger: quietLog(),
      admit,
    });
  }

  it('refuses a message the admission refuses, and never runs its handler', async () => {
    const handler = countHandler();
    const admit = vi.fn<Admission>(() => 'errors.inject.busy');

    expect(
      await admittingRouter(admit, handler).handle(
        { type: 'notes/count', payload: { fullName: 'o/r' } },
        GITHUB_PAGE,
      ),
    ).toEqual({ success: false, error: 'errors.inject.busy' });
    expect(handler).not.toHaveBeenCalled();
    expect(admit).toHaveBeenCalledWith(
      testProtocol['notes/count'],
      { fullName: 'o/r' },
      { sender: GITHUB_PAGE, senderKind: 'github-content' },
    );
  });

  it('runs an admitted message, and asks only about an allowed sender with a valid payload', async () => {
    const admit = vi.fn<Admission>(() => null);
    const router = admittingRouter(admit);

    expect(
      await router.handle({ type: 'notes/count', payload: { fullName: 'o/r' } }, DASHBOARD),
    ).toEqual({ success: true, data: { count: 3 } });
    await router.handle({ type: 'notes/count', payload: { fullName: 7 } }, GITHUB_PAGE);
    await router.handle({ type: 'capture/activeTab', payload: {} }, GITHUB_PAGE);
    expect(admit).toHaveBeenCalledOnce();
  });
});

describe('listenForMessages', () => {
  it('answers through sendResponse and returns true to keep the channel open', async () => {
    const router = createMessageRouter({
      handlers: { 'sync/cancel': () => Promise.resolve(ok({ accepted: false })) },
    });
    const stop = listenForMessages(router);
    const sendResponse = vi.fn();

    // The fake browser types a full MessageSender; the router reads the SenderInfo part of it.
    type MessageSender = Parameters<typeof fakeBrowser.runtime.onMessage.trigger>[1];
    const returned = await fakeBrowser.runtime.onMessage.trigger(
      { type: 'sync/cancel', payload: {} },
      DASHBOARD as MessageSender,
      sendResponse,
    );

    expect(returned).toEqual([true]);
    await vi.waitFor(() => {
      expect(sendResponse).toHaveBeenCalledWith({ success: true, data: { accepted: false } });
    });
    stop();
    expect(fakeBrowser.runtime.onMessage.hasListeners()).toBe(false);
  });

  it('rejects a runtime message whose sender carries no extension id', async () => {
    const cancel = vi.fn(() => Promise.resolve(ok({ accepted: true })));
    listenForMessages(createMessageRouter({ handlers: { 'sync/cancel': cancel } }));

    // fakeBrowser delivers sendMessage with an empty sender, so its origin cannot be checked.
    expect(await fakeBrowser.runtime.sendMessage({ type: 'sync/cancel', payload: {} })).toEqual({
      success: false,
      error: 'errors.messaging.forbidden',
    });
    expect(cancel).not.toHaveBeenCalled();
  });
});
