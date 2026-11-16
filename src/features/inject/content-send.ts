// The content script's sender (PRD 3.2): the same envelope, payload check and answer check as
// shared/messaging/client.ts, over the parts of the protocol a github.com page may send
// (protocol-inject.ts, protocol-library.ts) only, and of those only the types whose senders include
// the content script (UI security review L-5). The dashboard's part of the protocol carries the
// database schemas, and shared/db/schema.ts names the key entries of the token store: none of it
// may reach the content script bundle (scripts/build-checks.ts, security review L2).
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { en, type MessageKey } from '@/shared/i18n/en';
import type {
  MessageDefinition,
  MessageResponse,
  RequestPayload,
  ResponseData,
} from '@/shared/messaging/protocol';
import { injectMessages } from '@/shared/messaging/protocol-inject';
import { libraryMessages } from '@/shared/messaging/protocol-library';
import { err, ok } from '@/shared/result';

const PARTS = { ...injectMessages, ...libraryMessages } as const;
type Parts = typeof PARTS;

/** Security review L-5: only the types whose senders include the content script. */
export type ContentMessageType = {
  [K in keyof Parts]: 'github-content' extends Parts[K]['senders'][number] ? K : never;
}[keyof Parts];

const CONTENT_MESSAGES: ReadonlyMap<string, MessageDefinition> = new Map(
  Object.entries(PARTS).filter(([, definition]) =>
    (definition.senders as readonly string[]).includes('github-content'),
  ),
);

export const CONTENT_MESSAGE_TYPES: readonly string[] = [...CONTENT_MESSAGES.keys()];

const successSchema = z.object({ success: z.literal(true), data: z.unknown() });
const failureSchema = z.object({ success: z.literal(false), error: z.string() });

function isMessageKey(value: string): value is MessageKey {
  return Object.hasOwn(en, value);
}

function readAnswer(answer: unknown, data: z.ZodType): MessageResponse<unknown> {
  const success = successSchema.safeParse(answer);
  if (success.success) {
    const parsed = data.safeParse(success.data.data);
    // A success of the wrong shape: the background is another version of the extension, such
    // as one left running from before an update (the user's try-out, 2026-11-16).
    return parsed.success ? ok(parsed.data) : err('errors.messaging.outdated');
  }
  const failure = failureSchema.safeParse(answer);
  const known = failure.success && isMessageKey(failure.data.error) ? failure.data.error : null;
  return err(known ?? 'errors.messaging.failed');
}

/** Sends a content message; failures come back as `{ success: false, error }`, never thrown. */
export async function sendContentMessage<T extends ContentMessageType>(
  type: T,
  payload: RequestPayload<T>,
): Promise<MessageResponse<ResponseData<T>>> {
  const definition = CONTENT_MESSAGES.get(type);
  if (definition === undefined) {
    return err('errors.messaging.unsupported');
  }
  const request = definition.request.safeParse(payload);
  if (!request.success) {
    return err('errors.messaging.invalid');
  }
  try {
    const answer: unknown = await browser.runtime.sendMessage({ type, payload: request.data });
    // Safe: the data was parsed by this type's response schema (see client.ts, TS #30581).
    return readAnswer(answer, definition.response) as MessageResponse<ResponseData<T>>;
  } catch {
    return err('errors.messaging.unavailable');
  }
}

export type SendContent = typeof sendContentMessage;
