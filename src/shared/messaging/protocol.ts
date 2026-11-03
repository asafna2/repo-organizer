import { z } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';

export type SenderKind = 'extension-page' | 'github-content';

export interface MessageDefinition {
  readonly request: z.ZodType;
  readonly response: z.ZodType;
  readonly senders: readonly SenderKind[];
}

export type Protocol = Readonly<Record<string, MessageDefinition>>;

export const messageDefinitions = {
  'sync/start': {
    request: z.strictObject({ mode: z.enum(['full', 'incremental']) }),
    response: z.strictObject({ accepted: z.boolean() }),
    senders: ['extension-page'],
  },
  'sync/cancel': {
    request: z.strictObject({}),
    response: z.strictObject({ accepted: z.boolean() }),
    senders: ['extension-page'],
  },
} as const satisfies Protocol;

export type MessageDefinitions = typeof messageDefinitions;
export type MessageType = keyof MessageDefinitions;
export type PayloadOf<P extends Protocol, T extends keyof P> = z.output<P[T]['request']>;
export type HandlerDataOf<P extends Protocol, T extends keyof P> = z.input<P[T]['response']>;
export type RequestPayload<T extends MessageType> = z.input<MessageDefinitions[T]['request']>;
export type ResponseData<T extends MessageType> = z.output<MessageDefinitions[T]['response']>;
export type MessageResponse<T> = Result<T, MessageKey>;

export interface SenderInfo {
  readonly id?: string;
  readonly url?: string;
}

export interface SenderPolicy {
  readonly runtimeId: string;
  readonly extensionOrigin: string;
}

export const envelopeSchema: z.ZodType<{ readonly type: string; readonly payload: unknown }> =
  z.never();

export function classifySender(sender: SenderInfo, policy: SenderPolicy): SenderKind | null {
  throw new Error(`not implemented: ${typeof sender} ${typeof policy}`);
}
