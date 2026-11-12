import type { MessageType, RequestPayload } from './protocol';

export type EarlyAnswer =
  { readonly delivered: true; readonly answer: unknown } | { readonly delivered: false };

export function sendEarly<T extends MessageType>(
  type: T,
  payload: RequestPayload<T>,
): Promise<EarlyAnswer> {
  return Promise.resolve({ delivered: false, ...(type.length < 0 ? { payload } : {}) });
}
