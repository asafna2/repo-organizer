// The background's message router (PRD 3.2). For each runtime message it checks the sender, the
// envelope and the payload with Zod, asks the admission (security review M3: the budget of a
// github.com tab), calls the handler registered for the type, checks the data the handler
// returns, and answers with an ApiResponse. Unknown, malformed, foreign or refused messages get
// `{ success: false }` and nothing throws. Logs name the message type only, never a payload.
import { browser } from 'wxt/browser';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok } from '@/shared/result';
import {
  classifySender,
  envelopeSchema,
  messageDefinitions,
  type HandlerDataOf,
  type MessageDefinition,
  type MessageDefinitions,
  type MessageResponse,
  type PayloadOf,
  type Protocol,
  type SenderInfo,
  type SenderKind,
  type SenderPolicy,
} from './protocol';

export interface HandlerContext {
  readonly sender: SenderInfo;
  readonly senderKind: SenderKind;
}

export type MessageHandler<P extends Protocol, T extends keyof P> = (
  payload: PayloadOf<P, T>,
  context: HandlerContext,
) => Promise<MessageResponse<HandlerDataOf<P, T>>>;

/** Handlers by message type. A type without a handler answers `errors.messaging.unsupported`. */
export type MessageHandlers<P extends Protocol> = {
  readonly [T in keyof P]?: MessageHandler<P, T>;
};

/**
 * Decides, after the payload parsed, whether a message may run now (security review M3: the
 * budget of a github.com tab); null admits it, a message key refuses it.
 */
export type Admission = (
  definition: MessageDefinition,
  payload: unknown,
  call: HandlerContext,
) => MessageKey | null;

export interface RouterOptions<P extends Protocol> {
  readonly handlers: MessageHandlers<P>;
  /** Every message is admitted without one. */
  readonly admit?: Admission;
  /** `browser.runtime.id` by default. */
  readonly runtimeId?: string;
  /** `browser.runtime.getURL('/')` by default. */
  readonly extensionOrigin?: string;
  readonly logger?: Logger;
}

export interface MessageRouter {
  /** Checks and answers one message; never throws. */
  readonly handle: (message: unknown, sender: SenderInfo) => Promise<MessageResponse<unknown>>;
}

// A handler with its payload type erased. Every typed handler is assignable to it (a `never`
// parameter accepts any declared payload type), and the router only ever calls it with a payload
// it has just parsed with that handler's own request schema.
type ErasedHandler = (payload: never, context: HandlerContext) => Promise<MessageResponse<unknown>>;

interface RouterContext {
  readonly protocol: Protocol;
  readonly handlers: Readonly<Partial<Record<string, ErasedHandler>>>;
  readonly policy: SenderPolicy;
  readonly log: Logger;
  readonly admit: Admission | undefined;
}

function definitionOf(protocol: Protocol, type: string): MessageDefinition | undefined {
  // Own keys only: `constructor` or `__proto__` must never reach a lookup.
  return Object.hasOwn(protocol, type) ? protocol[type] : undefined;
}

function reject(log: Logger, error: MessageKey, reason: string): MessageResponse<never> {
  log.warn('Rejected a runtime message.', { reason });
  return err(error);
}

async function runHandler(
  log: Logger,
  type: string,
  definition: MessageDefinition,
  run: () => Promise<MessageResponse<unknown>>,
): Promise<MessageResponse<unknown>> {
  try {
    const result = await run();
    if (!result.success) {
      return result;
    }
    const data = definition.response.safeParse(result.data);
    if (data.success) {
      return ok(data.data);
    }
    log.error('A message handler returned data of the wrong shape.', { type });
  } catch {
    log.error('A message handler failed.', { type });
  }
  return err('errors.messaging.failed');
}

async function dispatch(
  context: RouterContext,
  type: string,
  definition: MessageDefinition,
  payload: unknown,
  call: HandlerContext,
): Promise<MessageResponse<unknown>> {
  if (!definition.senders.includes(call.senderKind)) {
    return reject(context.log, 'errors.messaging.forbidden', 'sender kind');
  }
  const parsed = definition.request.safeParse(payload);
  if (!parsed.success) {
    return reject(context.log, 'errors.messaging.invalid', 'payload');
  }
  const refused = context.admit?.(definition, parsed.data, call) ?? null;
  if (refused !== null) {
    return reject(context.log, refused, 'budget');
  }
  const handler = context.handlers[type];
  if (handler === undefined) {
    return err('errors.messaging.unsupported');
  }
  // Safe: `parsed.data` was produced by this type's request schema (see ErasedHandler).
  return runHandler(context.log, type, definition, () => handler(parsed.data as never, call));
}

function createHandle(context: RouterContext): MessageRouter['handle'] {
  return async (message, sender) => {
    const senderKind = classifySender(sender, context.policy);
    if (senderKind === null) {
      return reject(context.log, 'errors.messaging.forbidden', 'foreign sender');
    }
    const envelope = envelopeSchema.safeParse(message);
    if (!envelope.success) {
      return reject(context.log, 'errors.messaging.invalid', 'envelope');
    }
    const { type, payload } = envelope.data;
    const definition = definitionOf(context.protocol, type);
    if (definition === undefined) {
      return reject(context.log, 'errors.messaging.invalid', 'unknown type');
    }
    return dispatch(context, type, definition, payload, { sender, senderKind });
  };
}

/** A router for any protocol; tests use their own, the background uses `createMessageRouter`. */
export function createProtocolRouter<P extends Protocol>(
  protocol: P,
  options: RouterOptions<P>,
): MessageRouter {
  return {
    handle: createHandle({
      protocol,
      handlers: options.handlers,
      policy: {
        runtimeId: options.runtimeId ?? browser.runtime.id,
        extensionOrigin: options.extensionOrigin ?? browser.runtime.getURL('/'),
      },
      log: options.logger ?? sharedLogger,
      admit: options.admit,
    }),
  };
}

/** The router for the app protocol (`messageDefinitions`). */
export function createMessageRouter(options: RouterOptions<MessageDefinitions>): MessageRouter {
  return createProtocolRouter(messageDefinitions, options);
}

/** Answers runtime messages with `router`; returns a function that stops listening. */
export function listenForMessages(router: MessageRouter): () => void {
  const listener = (
    message: unknown,
    sender: SenderInfo,
    sendResponse: (response: unknown) => void,
  ): true => {
    void router
      .handle(message, sender)
      .then(sendResponse)
      .catch(() => {
        // The sending page closed before the answer arrived; nobody is left to tell.
      });
    // Answer asynchronously: returning true keeps the channel open (Chrome MV3, Firefox).
    return true;
  };
  browser.runtime.onMessage.addListener(listener);
  return () => {
    browser.runtime.onMessage.removeListener(listener);
  };
}
