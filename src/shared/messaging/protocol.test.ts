import { describe, expect, it } from 'vitest';
import {
  classifySender,
  envelopeSchema,
  messageDefinitions,
  type SenderInfo,
  type SenderPolicy,
} from './protocol';

const ID = 'test-extension-id';
const ORIGIN = `chrome-extension://${ID}/`;
const policy: SenderPolicy = { runtimeId: ID, extensionOrigin: ORIGIN };

describe('envelopeSchema', () => {
  it('accepts { type, payload }', () => {
    expect(
      envelopeSchema.safeParse({ type: 'sync/start', payload: { mode: 'full' } }).success,
    ).toBe(true);
  });

  it.each([
    ['null', null],
    ['a bare string', 'sync/start'],
    ['a list', []],
    ['a numeric type', { type: 7, payload: {} }],
    ['an empty type', { type: '', payload: {} }],
    ['an oversized type', { type: 'x'.repeat(65), payload: {} }],
    ['an extra key', { type: 'sync/start', payload: {}, token: 'x' }],
  ])('rejects %s', (_label, message) => {
    expect(envelopeSchema.safeParse(message).success).toBe(false);
  });
});

describe('messageDefinitions', () => {
  it('lists the dashboard messages, accepted from extension pages only', () => {
    expect(Object.keys(messageDefinitions).toSorted()).toEqual([
      'lists/import',
      'repos/list',
      'sync/cancel',
      'sync/start',
      'sync/status',
    ]);
    for (const definition of Object.values(messageDefinitions)) {
      expect(definition.senders).toEqual(['extension-page']);
    }
  });

  it('validates payloads strictly', () => {
    const start = messageDefinitions['sync/start'].request;

    expect(start.safeParse({ mode: 'full' }).success).toBe(true);
    expect(start.safeParse({ mode: 'incremental' }).success).toBe(true);
    expect(start.safeParse({ mode: 'everything' }).success).toBe(false);
    expect(start.safeParse({ mode: 'full', token: 'x' }).success).toBe(false);
    expect(messageDefinitions['sync/cancel'].request.safeParse({ extra: 1 }).success).toBe(false);
    expect(messageDefinitions['sync/status'].request.safeParse({}).success).toBe(true);
  });

  it('takes no payload for lists/import and answers its counts or the skip of gate G1', () => {
    const { request, response } = messageDefinitions['lists/import'];
    const imported = {
      ...{ status: 'imported', lists: 2, foldersCreated: 1, foldersReused: 1 },
      ...{ itemsAdded: 3, itemsSkipped: 0, requests: 2 },
    };
    const skipped = { status: 'skipped', reason: 'no-access', messageKey: 'errors.lists.noAccess' };

    expect(request.safeParse({}).success).toBe(true);
    expect(request.safeParse({ token: 'x' }).success).toBe(false);
    expect(response.safeParse(imported).success).toBe(true);
    expect(response.safeParse(skipped).success).toBe(true);
    expect(response.safeParse({ ...imported, lists: -1 }).success).toBe(false);
    expect(response.safeParse({ ...skipped, reason: 'offline' }).success).toBe(false);
    expect(response.safeParse({ ...skipped, messageKey: 'errors.github.auth' }).success).toBe(
      false,
    );
  });

  it('limits repos/list to pages of 1 to 500 records', () => {
    const list = messageDefinitions['repos/list'].request;

    expect(list.safeParse({ offset: 0, limit: 500 }).success).toBe(true);
    expect(list.safeParse({ offset: 0, limit: 0 }).success).toBe(false);
    expect(list.safeParse({ offset: 0, limit: 501 }).success).toBe(false);
    expect(list.safeParse({ offset: -1, limit: 10 }).success).toBe(false);
    expect(list.safeParse({ offset: 1.5, limit: 10 }).success).toBe(false);
  });
});

describe('classifySender', () => {
  it.each<[string, SenderInfo, string | null]>([
    ['the dashboard', { id: ID, url: `${ORIGIN}dashboard.html#/settings` }, 'extension-page'],
    ['the options page', { id: ID, url: `${ORIGIN}options.html` }, 'extension-page'],
    [
      'a github.com page',
      { id: ID, url: 'https://github.com/example-org/toolkit' },
      'github-content',
    ],
    ['another extension', { id: 'other-extension', url: `${ORIGIN}dashboard.html` }, null],
    ['a sender without an id', { url: `${ORIGIN}dashboard.html` }, null],
    ['a sender without a URL', { id: ID }, null],
    ['a look-alike host', { id: ID, url: 'https://github.com.evil.example/x' }, null],
    ['plain http', { id: ID, url: 'http://github.com/example-org' }, null],
    ['a github subdomain', { id: ID, url: 'https://gist.github.com/example-user' }, null],
    [
      'another extension origin',
      { id: ID, url: 'chrome-extension://other-extension/x.html' },
      null,
    ],
    ['an empty sender', {}, null],
  ])('classifies %s', (_label, sender, expected) => {
    expect(classifySender(sender, policy)).toBe(expected);
  });

  it('accepts no extension page when the extension origin is unknown', () => {
    expect(
      classifySender(
        { id: ID, url: 'https://example.test/' },
        { runtimeId: ID, extensionOrigin: '' },
      ),
    ).toBeNull();
  });
});
