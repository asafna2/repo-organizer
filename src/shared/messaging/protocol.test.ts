import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_PARTS,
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
  // Try-out 2026-11-12, code review M3 (D58): the popup's quick save is a page of the extension's.
  it('accepts the dashboard messages from extension pages only', () => {
    const dashboard = [
      'lists/import',
      'repos/list',
      'sync/cancel',
      'sync/start',
      'sync/status',
      'saved/quickSave',
    ];
    for (const type of dashboard) {
      expect(Object.hasOwn(messageDefinitions, type)).toBe(true);
      expect(Object.getOwnPropertyDescriptor(messageDefinitions, type)?.value).toMatchObject({
        senders: ['extension-page'],
      });
    }
  });

  // Security review L9: a new type the content script may send is a reviewed change of this list,
  // not something a prefix lets through. M1, M3: no link URL leaves through links/listByOwner, and
  // no message deletes from github.com (links/remove and saved/remove are gone; a page opens the
  // dashboard for that). UI review L-5: owner/listRepos is the dashboard's, and folders/list is gone.
  it('accepts the content script on exactly the reviewed message types (Phase 7)', () => {
    const fromContent = Object.entries(messageDefinitions)
      .filter(([, definition]) =>
        (definition.senders as readonly string[]).includes('github-content'),
      )
      .map(([type]) => type)
      .toSorted();

    // Round 3 (D56, the user's items 16 and 17): the library state of a repository page and the
    // count of an owner page, without notes, links or tags.
    expect(fromContent).toEqual([
      'annotations/byFullNames',
      'annotations/get',
      'annotations/state',
      'annotations/update',
      'dashboard/open',
      'inject/context',
      'inject/diagnostic',
      'inject/hidePage',
      'links/add',
      'links/listByOwner',
      'links/open',
      'links/update',
      'owner/libraryCount',
      'saved/add',
      'tags/create',
      'tags/search',
    ]);
    expect(Object.hasOwn(messageDefinitions, 'links/remove')).toBe(false);
    expect(Object.hasOwn(messageDefinitions, 'saved/remove')).toBe(false);
    expect(Object.hasOwn(messageDefinitions, 'folders/list')).toBe(false);
  });

  // Security review M3: what each content script message spends of its tab's budget.
  it('gives every change from github.com its budget cost', () => {
    const costs = Object.fromEntries(
      Object.entries(messageDefinitions)
        .filter(([, definition]) =>
          (definition.senders as readonly string[]).includes('github-content'),
        )
        .map(([type, definition]) => [type, 'cost' in definition ? definition.cost : []]),
    );

    expect(costs).toEqual({
      'annotations/byFullNames': [],
      'annotations/get': [],
      // Security review LOW-2 (round 3): free, but a tab names at most 20 repositories a minute.
      'annotations/state': ['state'],
      'annotations/update': ['write'],
      'dashboard/open': ['open'],
      'inject/context': [],
      'inject/diagnostic': ['report'],
      'inject/hidePage': ['write'],
      'links/add': ['write'],
      'links/listByOwner': [],
      'links/open': ['open'],
      'links/update': ['write'],
      // A cached GET /users/{login} at most, sent as an owner bar mounts. Security review LOW-1
      // (round 3): from a bucket of its own (a few distinct owners a minute), never the token's.
      'owner/libraryCount': ['lookup'],
      'saved/add': ['write', 'token'],
      'tags/create': ['write'],
      'tags/search': [],
    });
  });

  it('accepts owner/listRepos from extension pages only, for the dashboard import (L-5)', () => {
    expect(messageDefinitions['owner/listRepos'].senders).toEqual(['extension-page']);
  });

  // Security review L9: a type defined in two parts would silently take the senders of the later.
  it('keeps the parts of the protocol apart, and the protocol is exactly their union', () => {
    const parts = Object.values(PROTOCOL_PARTS).map((part) => Object.keys(part));
    const all = parts.flat();

    expect(Object.keys(PROTOCOL_PARTS)).toEqual(['core', 'inject', 'library', 'owners', 'gist']);
    expect(new Set(all).size).toBe(all.length);
    expect(all.toSorted()).toEqual(Object.keys(messageDefinitions).toSorted());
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

  // Phase 7 security: the origin Chrome reports wins over the URL, the URL is parsed (never
  // matched as a prefix) where the origin is missing, and only the top frame is a content script.
  it.each<[string, SenderInfo, string | null]>([
    [
      'github.com by origin and URL',
      { id: ID, origin: 'https://github.com', url: 'https://github.com/example-org/toolkit' },
      'github-content',
    ],
    [
      'the top frame of github.com',
      { id: ID, frameId: 0, url: 'https://github.com/example-user?tab=stars' },
      'github-content',
    ],
    [
      'a subframe on github.com',
      { id: ID, frameId: 3, origin: 'https://github.com', url: 'https://github.com/x/y' },
      null,
    ],
    [
      'a foreign origin with a github.com URL',
      { id: ID, origin: 'https://example.test', url: 'https://github.com/x/y' },
      null,
    ],
    [
      'a github.com origin with a foreign URL',
      { id: ID, origin: 'https://github.com', url: 'https://example.test/x' },
      null,
    ],
    ['an opaque origin', { id: ID, origin: 'null', url: 'https://github.com/x/y' }, null],
    ['a URL with a port', { id: ID, url: 'https://github.com:8443/x/y' }, null],
    ['a URL with credentials', { id: ID, url: 'https://user@github.com/x/y' }, null],
    ['an unparsable URL', { id: ID, url: 'https://github.com/%%%' }, 'github-content'],
    ['a relative URL', { id: ID, url: '/example-org/toolkit' }, null],
    [
      'another extension with a github.com origin',
      { id: 'other-extension', origin: 'https://github.com', url: 'https://github.com/x/y' },
      null,
    ],
  ])('classifies %s', (_label, sender, expected) => {
    expect(classifySender(sender, policy)).toBe(expected);
  });

  // Security review L5: the parsed protocol must be https (a blob: URL of github.com has the
  // github.com origin), and an extension page's reported origin must be this extension's.
  it.each<[string, SenderInfo, string | null]>([
    ['a blob URL of github.com', { id: ID, url: 'blob:https://github.com/0f1e2d3c' }, null],
    [
      'a blob URL with the github.com origin reported',
      { id: ID, origin: 'https://github.com', url: 'blob:https://github.com/0f1e2d3c' },
      null,
    ],
    [
      'an extension page whose origin is another extension',
      { id: ID, url: `${ORIGIN}dashboard.html`, origin: 'chrome-extension://other-extension' },
      null,
    ],
    [
      'an extension page whose origin is github.com',
      { id: ID, url: `${ORIGIN}dashboard.html`, origin: 'https://github.com' },
      null,
    ],
    [
      'an extension page that reports its own origin',
      { id: ID, url: `${ORIGIN}dashboard.html`, origin: ORIGIN.slice(0, -1) },
      'extension-page',
    ],
  ])('classifies %s', (_label, sender, expected) => {
    expect(classifySender(sender, policy)).toBe(expected);
  });

  it('keeps an extension page an extension page whatever its frame', () => {
    expect(
      classifySender(
        { id: ID, frameId: 0, url: `${ORIGIN}popup.html`, origin: ORIGIN.slice(0, -1) },
        policy,
      ),
    ).toBe('extension-page');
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
