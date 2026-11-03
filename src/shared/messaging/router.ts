import type { Logger } from '@/shared/logger';
import type {
  HandlerDataOf,
  MessageDefinitions,
  MessageResponse,
  PayloadOf,
  Protocol,
  SenderInfo,
  SenderKind,
} from './protocol';

export interface HandlerContext {
  readonly sender: SenderInfo;
  readonly senderKind: SenderKind;
}

export type MessageHandler<P extends Protocol, T extends keyof P> = (
  payload: PayloadOf<P, T>,
  context: HandlerContext,
) => Promise<MessageResponse<HandlerDataOf<P, T>>>;

export type MessageHandlers<P extends Protocol> = {
  readonly [T in keyof P]?: MessageHandler<P, T>;
};

export interface RouterOptions<P extends Protocol> {
  readonly handlers: MessageHandlers<P>;
  readonly runtimeId?: string;
  readonly extensionOrigin?: string;
  readonly logger?: Logger;
}

export interface MessageRouter {
  readonly handle: (message: unknown, sender: SenderInfo) => Promise<MessageResponse<unknown>>;
}

export function createProtocolRouter<P extends Protocol>(
  protocol: P,
  options: RouterOptions<P>,
): MessageRouter {
  throw new Error(`not implemented: ${typeof protocol} ${typeof options}`);
}

export function createMessageRouter(options: RouterOptions<MessageDefinitions>): MessageRouter {
  throw new Error(`not implemented: ${typeof options}`);
}

export function listenForMessages(router: MessageRouter): () => void {
  throw new Error(`not implemented: ${typeof router}`);
}
