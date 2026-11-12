// Sends a request from a page to the background and checks the answer (PRD 3.2). The payload is
// validated before it is sent, and the answer against the protocol's response schema. Failures
// come back as `{ success: false, error }` with an i18n message key, never as exceptions.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { en, type MessageKey } from '@/shared/i18n/en';
import { err, ok } from '@/shared/result';
import type { EarlyAnswer } from './early-request';
import {
  messageDefinitions,
  type MessageDefinition,
  type MessageResponse,
  type MessageType,
  type RequestPayload,
  type ResponseData,
} from './protocol';

const successSchema = z.object({ success: z.literal(true), data: z.unknown() });
const failureSchema = z.object({ success: z.literal(false), error: z.string() });

function isMessageKey(value: string): value is MessageKey {
  return Object.hasOwn(en, value);
}

function readAnswer(answer: unknown, data: z.ZodType): MessageResponse<unknown> {
  const success = successSchema.safeParse(answer);
  if (success.success) {
    const parsed = data.safeParse(success.data.data);
    return parsed.success ? ok(parsed.data) : err('errors.messaging.failed');
  }
  const failure = failureSchema.safeParse(answer);
  const known = failure.success && isMessageKey(failure.data.error) ? failure.data.error : null;
  return err(known ?? 'errors.messaging.failed');
}

/**
 * The checked answer of an ask sent early and raw (early-request.ts, perf 2026-11-12) that has
 * come: the same response schema and error keys as sendMessage; an answer not delivered is an
 * unavailable background. Code review P-M2: synchronous, for an answer that came before the page
 * drew.
 */
export function checkEarly<T extends MessageType>(
  type: T,
  sent: EarlyAnswer,
): MessageResponse<ResponseData<T>> {
  if (!sent.delivered) {
    return err('errors.messaging.unavailable');
  }
  const definition: MessageDefinition = messageDefinitions[type];
  // Safe as in sendMessage: the data was parsed by this type's response schema (TS #30581).
  return readAnswer(sent.answer, definition.response) as MessageResponse<ResponseData<T>>;
}

/** checkEarly, once the early ask's answer has come. */
export async function answerOfEarly<T extends MessageType>(
  type: T,
  early: Promise<EarlyAnswer>,
): Promise<MessageResponse<ResponseData<T>>> {
  return checkEarly(type, await early);
}

export async function sendMessage<T extends MessageType>(
  type: T,
  payload: RequestPayload<T>,
): Promise<MessageResponse<ResponseData<T>>> {
  const definition: MessageDefinition = messageDefinitions[type];
  const request = definition.request.safeParse(payload);
  if (!request.success) {
    return err('errors.messaging.invalid');
  }
  try {
    const answer: unknown = await browser.runtime.sendMessage({ type, payload: request.data });
    // Safe: the data was parsed by this type's response schema, whose output is ResponseData<T>.
    // TypeScript cannot correlate a generic key with its schema in the record (TS #30581).
    return readAnswer(answer, definition.response) as MessageResponse<ResponseData<T>>;
  } catch {
    // No listener: the background is starting, was stopped, or the extension was reloaded.
    return err('errors.messaging.unavailable');
  }
}
