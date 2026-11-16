// Phase 7 messages about one repository of the library (PRD 3.2, FR-17, FR-19): the links of the
// repository on the sender's page (T7.16), saving it in the extension (T7.24), and the popup's
// read of the active tab (T7.17). URLs from a page are raw text here: the background validates
// them with the one link schema (links/link-schema.ts), whatever the UI did. Security review M1:
// a link's URL never goes to the content script (share links of Drive documents and AI chats must
// not enter github.com's renderer): it gets each link's host and title, and `links/open` has the
// background open the link. M3: a github.com page deletes nothing; removing a link or ending a
// saved state happens in the dashboard, which writes IndexedDB itself.
import { z } from 'zod';
import { USER_DATA_LIMITS, fullNameSchema, recordIdSchema } from '@/shared/db/user-schema';
import { en, type MessageKey } from '@/shared/i18n/en';
import type { MessageDefinition } from './protocol';

/** Raw text, before normalization adds a scheme; the stored URL is at most 2,048 characters. */
const RAW_URL_MAX = 4096;
/** A DNS name has at most 253 characters. */
const HOST_MAX = 253;

/** A link as the panel of a repository page shows it: never its URL (security review M1). */
export const linkViewSchema = z.strictObject({
  id: recordIdSchema,
  /** The hostname only (links/link-schema.ts linkHost), for the label and the kind icon. */
  host: z.string().max(HOST_MAX),
  title: z.string().max(USER_DATA_LIMITS.linkTitle),
  position: z.number(),
});
export type LinkView = z.output<typeof linkViewSchema>;

export const capturedTabSchema = z.strictObject({
  url: z.string().max(USER_DATA_LIMITS.linkUrl),
  title: z.string().max(USER_DATA_LIMITS.linkTitle),
  /** `pending`: from the context menu (capture.pending); `tab`: the active tab. */
  source: z.enum(['pending', 'tab']),
  /** Token-like parts left the URL (security review M2, L10); the form says so. */
  stripped: z.boolean(),
});
export type CapturedTab = z.output<typeof capturedTabSchema>;

/** A message key of the catalogs, as a typed failure in an answer carries one. */
const messageKeySchema = z.custom<MessageKey>(
  (value) => typeof value === 'string' && Object.hasOwn(en, value),
);

/**
 * Try-out 2026-11-12, code review M3 (D58): why a quick save failed, with what its message needs
 * (the error of an answer is a key alone). `token`: no token or a refused one, which the token
 * settings fix. `retryAt`: when to try again (epoch milliseconds), shown as `{time}`.
 */
export const quickSaveFailureSchema = z.strictObject({
  kind: z.enum(['token', 'other']),
  messageKey: messageKeySchema,
  params: z.record(z.string().max(40), z.union([z.string().max(300), z.number()])).optional(),
  retryAt: z.number().int().nonnegative().optional(),
});
export type QuickSaveFailure = z.output<typeof quickSaveFailureSchema>;

/** The answer of `saved/quickSave`: the saved repository (or one there already), or why not. */
const quickSaveAnswerSchema = z.union([
  z.strictObject({
    status: z.enum(['saved', 'exists']),
    repoId: z.number().int().positive(),
    fullName: fullNameSchema,
  }),
  z.strictObject({ status: z.literal('failed'), failure: quickSaveFailureSchema }),
]);
export type QuickSaveAnswer = z.output<typeof quickSaveAnswerSchema>;

const CONTENT = ['github-content'] as const;

export const libraryMessages = {
  /** The live links of the repository on the sender's page, in display order. */
  'links/listByOwner': {
    request: z.strictObject({ fullName: fullNameSchema }),
    response: z.strictObject({
      links: z.array(linkViewSchema).max(USER_DATA_LIMITS.linksPerOwner).readonly(),
    }),
    senders: CONTENT,
  },
  'links/add': {
    request: z.strictObject({
      fullName: fullNameSchema,
      url: z.string().max(RAW_URL_MAX),
      title: z.string().max(RAW_URL_MAX).optional(),
    }),
    response: z.strictObject({ link: linkViewSchema }),
    senders: CONTENT,
    cost: ['write'],
  },
  'links/update': {
    request: z.strictObject({
      fullName: fullNameSchema,
      id: recordIdSchema,
      title: z.string().max(RAW_URL_MAX),
    }),
    response: z.strictObject({ link: linkViewSchema }),
    senders: CONTENT,
    cost: ['write'],
  },
  /** Opens a link of the repository on the sender's page in a new tab, from the background. */
  'links/open': {
    request: z.strictObject({ fullName: fullNameSchema, id: recordIdSchema }),
    response: z.strictObject({ opened: z.boolean() }),
    senders: CONTENT,
    cost: ['open'],
  },
  /** Saves the repository of the sender's page in the extension (FR-19). */
  'saved/add': {
    request: z.strictObject({ fullName: fullNameSchema }),
    response: z.strictObject({
      status: z.enum(['saved', 'exists']),
      repoId: z.number().int().positive(),
    }),
    senders: CONTENT,
    cost: ['write', 'token'],
  },
  /**
   * Try-out 2026-11-12, code review M3 (D58): the popup's quick save of the repository of its
   * page, run in the background, which outlives the popup (Chrome closes it on a lost focus). On
   * a save, or a repository the library has, the background opens the dashboard at its details.
   */
  'saved/quickSave': {
    request: z.strictObject({ fullName: fullNameSchema }),
    response: quickSaveAnswerSchema,
    senders: ['extension-page'],
  },
  /** The popup and `#/capture`: the pending context menu capture, else the active tab. */
  'capture/activeTab': {
    request: z.strictObject({}),
    response: capturedTabSchema,
    senders: ['extension-page'],
  },
} as const satisfies Readonly<Record<string, MessageDefinition>>;
