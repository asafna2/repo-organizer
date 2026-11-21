// The runtime message protocol (PRD 3.2). On the wire a request is `{ type, payload }`: a
// discriminated union on `type`. The router checks the envelope, then the payload against the
// schema registered for that type, then the handler's data against the response schema. Every
// answer is an ApiResponse whose `error` is an i18n message key. No message carries the token.
//
// To add a message: add an entry below (payload schema with size limits, response schema, and
// the sender kinds allowed), register a handler in the background (`createMessageRouter`), and
// call it from a page with `sendMessage(type, payload)`.
import { z } from 'zod';
import { repoRecordSchema, syncStateSchema } from '@/shared/db/schema';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import { injectMessages } from './protocol-inject';
import { libraryMessages } from './protocol-library';
import { gistMessages } from './protocol-gist';
import { ownerMessages } from './protocol-owners';

/** The most repositories one `repos/list` answer carries. */
export const REPOS_PAGE_LIMIT = 500;

/** Extension pages (dashboard, options, popup), or the content script on github.com (P7). */
export type SenderKind = 'extension-page' | 'github-content';

/**
 * What a content script message spends of its tab's budget (security review M3,
 * content-budget.ts): a change of user data or settings, a request with the token, a new tab or
 * a moved dashboard, or a diagnostic report. Reads cost nothing. Round 3: an owner looked up as
 * the owner bar mounts (`lookup`, security review LOW-1: a bucket apart from the token's) and the
 * library state of a repository (`state`, LOW-2): both count distinct names, and a repeat is free.
 * D59 (R5-M1): a library state that carries the folders and tags of its repository (D60: and the
 * start of its note and its first links) (`names`) counts distinct repositories in a tighter
 * bucket of its own, spent by the handler.
 */
export type ContentCost = 'write' | 'token' | 'open' | 'report' | 'lookup' | 'state' | 'names';

export interface MessageDefinition {
  /** The payload; use strict objects and size limits (PRD 3.2). */
  readonly request: z.ZodType;
  /** The `data` of a successful answer. */
  readonly response: z.ZodType;
  readonly senders: readonly SenderKind[];
  /** What a message from the content script spends (M3); none for reads. */
  readonly cost?: readonly ContentCost[];
  /** What this payload spends on top of `cost` (UI security review L-4); none by default. */
  readonly payloadCost?: (payload: unknown) => readonly ContentCost[];
}

export type Protocol = Readonly<Record<string, MessageDefinition>>;

const countSchema = z.number().int().nonnegative();

/** The answer of `lists/import`: what the import did, or the documented skip of Gate G1. */
const listsImportResultSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('imported'),
    lists: countSchema,
    foldersCreated: countSchema,
    foldersReused: countSchema,
    itemsAdded: countSchema,
    itemsSkipped: countSchema,
    requests: countSchema,
  }),
  z.strictObject({
    status: z.literal('skipped'),
    reason: z.literal('no-access'),
    messageKey: z.literal('errors.lists.noAccess' satisfies MessageKey),
  }),
]);

/** The dashboard's own messages (Phases 2 to 4). */
const coreMessages = {
  /** Dashboard: run a corpus sync now ("Sync now", PRD 3.5). */
  'sync/start': {
    request: z.strictObject({ mode: z.enum(['full', 'incremental']) }),
    response: z.strictObject({ accepted: z.boolean() }),
    senders: ['extension-page'],
  },
  /** Dashboard: stop the running sync at its next checkpoint. */
  'sync/cancel': {
    request: z.strictObject({}),
    response: z.strictObject({ accepted: z.boolean() }),
    senders: ['extension-page'],
  },
  /** Dashboard: the sync state of each source, and whether the background is syncing now. */
  'sync/status': {
    request: z.strictObject({}),
    response: z.strictObject({
      running: z.boolean(),
      starred: syncStateSchema,
      owned: syncStateSchema,
    }),
    senders: ['extension-page'],
  },
  /**
   * Dashboard: a page of stored repositories in id order. Extension pages may also read the
   * database directly (PRD 3.1); this serves pages of at most 500 records.
   */
  'repos/list': {
    request: z.strictObject({
      offset: z.number().int().min(0).max(1_000_000),
      limit: z.number().int().min(1).max(REPOS_PAGE_LIMIT),
      /** Pages after this id: unlike `offset`, a sync writing meanwhile moves nothing (L10). */
      afterId: z.number().int().positive().optional(),
    }),
    response: z.strictObject({
      total: z.number().int().nonnegative(),
      items: z.array(repoRecordSchema).max(REPOS_PAGE_LIMIT).readonly(),
    }),
    senders: ['extension-page'],
  },
  /**
   * Dashboard: import the viewer's GitHub Lists once as top-level folders, reading only (T4.10).
   * A token that cannot read Lists (Gate G1) answers `skipped`, never an error.
   */
  'lists/import': {
    request: z.strictObject({}),
    response: listsImportResultSchema,
    senders: ['extension-page'],
  },
  /**
   * Round 3, the user's item 17 (T11.06 brought forward): check how the viewer's own forks stand
   * against their upstreams now, the one named or every one, fresh checks too.
   */
  'forks/refresh': {
    request: z.strictObject({ repoId: z.number().int().positive().optional() }),
    response: z.strictObject({ checked: countSchema, failed: countSchema, stopped: z.boolean() }),
    senders: ['extension-page'],
  },
} as const satisfies Protocol;

/**
 * The parts of the protocol. Phase 7: the github.com content script (protocol-inject.ts), the
 * links, saved state and tab capture of one repository (protocol-library.ts), and the
 * repositories of an owner page (FR-19, protocol-owners.ts). Phase 8: Gist sync, for extension
 * pages only (FR-13, protocol-gist.ts). Security review L9: no two parts
 * define the same type (a test checks it), so no spread silently replaces another's senders.
 */
export const PROTOCOL_PARTS = {
  core: coreMessages,
  inject: injectMessages,
  library: libraryMessages,
  owners: ownerMessages,
  gist: gistMessages,
} as const;

export const messageDefinitions = {
  ...coreMessages,
  ...injectMessages,
  ...libraryMessages,
  ...ownerMessages,
  ...gistMessages,
} as const satisfies Protocol;

export type MessageDefinitions = typeof messageDefinitions;
export type MessageType = keyof MessageDefinitions;
/** What a handler receives: the parsed payload. */
export type PayloadOf<P extends Protocol, T extends keyof P> = z.output<P[T]['request']>;
/** What a handler returns as data, before the router validates it. */
export type HandlerDataOf<P extends Protocol, T extends keyof P> = z.input<P[T]['response']>;
/** What a page sends. */
export type RequestPayload<T extends MessageType> = z.input<MessageDefinitions[T]['request']>;
/** What a page receives. */
export type ResponseData<T extends MessageType> = z.output<MessageDefinitions[T]['response']>;
/** An ApiResponse whose error is an i18n key. */
export type MessageResponse<T> = Result<T, MessageKey>;

/** The fields of `runtime.MessageSender` the checks use. */
export interface SenderInfo {
  readonly id?: string;
  readonly url?: string;
  /** The origin of the sending document (Chrome); missing in some browsers. */
  readonly origin?: string;
  /** 0 for the top frame of a tab. */
  readonly frameId?: number;
  /** The tab of a content script; its id keys the budget of security review M3. */
  readonly tab?: { readonly id?: number | undefined };
}

export interface SenderPolicy {
  /** `browser.runtime.id` */
  readonly runtimeId: string;
  /** `browser.runtime.getURL('/')`, for example `chrome-extension://<id>/` */
  readonly extensionOrigin: string;
}

export const GITHUB_PAGE_PREFIX = 'https://github.com/';
export const GITHUB_ORIGIN = 'https://github.com';

/**
 * Phase 7: a content script on github.com. The URL must parse to an https URL of the github.com
 * origin (no port, no credentials; security review L5: a blob: URL of github.com has that origin
 * too), the origin the browser reports must agree where it gives one, and only the top frame
 * counts. The page URL is a consistency check for per-repo requests, not a secret.
 */
function isGitHubTopFrame(sender: SenderInfo, url: string): boolean {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  return (
    parsed !== null &&
    parsed.protocol === 'https:' &&
    parsed.origin === GITHUB_ORIGIN &&
    parsed.username === '' &&
    parsed.password === '' &&
    (sender.origin === undefined || sender.origin === GITHUB_ORIGIN) &&
    (sender.frameId === undefined || sender.frameId === 0)
  );
}

export const envelopeSchema = z.strictObject({
  type: z.string().min(1).max(64),
  payload: z.unknown(),
});

/**
 * An extension page: its URL starts with this extension's origin, and the origin the browser
 * reports, where it gives one, is that origin (security review L5, as for github.com).
 */
function isExtensionPage(sender: SenderInfo, url: string, extensionOrigin: string): boolean {
  return (
    extensionOrigin.endsWith('/') &&
    url.startsWith(extensionOrigin) &&
    (sender.origin === undefined || sender.origin === extensionOrigin.slice(0, -1))
  );
}

/**
 * PRD 3.2: a sender must carry this extension's id, and a URL of an extension page or of the top
 * frame of https://github.com (a content script). Anything else is foreign and gets null.
 */
export function classifySender(sender: SenderInfo, policy: SenderPolicy): SenderKind | null {
  const { url } = sender;
  if (sender.id === undefined || sender.id !== policy.runtimeId || url === undefined) {
    return null;
  }
  if (isExtensionPage(sender, url, policy.extensionOrigin)) {
    return 'extension-page';
  }
  return isGitHubTopFrame(sender, url) ? 'github-content' : null;
}
