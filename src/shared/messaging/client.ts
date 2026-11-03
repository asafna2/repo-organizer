import type { MessageResponse, MessageType, RequestPayload, ResponseData } from './protocol';

export function sendMessage<T extends MessageType>(
  type: T,
  payload: RequestPayload<T>,
): Promise<MessageResponse<ResponseData<T>>> {
  throw new Error(`not implemented: ${type} ${typeof payload}`);
}
