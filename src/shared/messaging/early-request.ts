// Perf (2026-11-12, the user's report of a slow popup, often with an inactive service worker): a
// page may ask the background before the protocol's schemas load (they come with the page's main
// script), so a stopped service worker starts while the page still loads. The payload is a constant
// its caller vouches for (the background checks it as it checks any other), and the answer is
// checked later by client.ts answerOfEarly with the protocol's response schema. The promise never
// rejects: no listener, or a send that throws, is an answer that was not delivered.
import { browser } from 'wxt/browser';
import type { MessageType, RequestPayload } from './protocol';

export type EarlyAnswer =
  { readonly delivered: true; readonly answer: unknown } | { readonly delivered: false };

const NOT_DELIVERED: EarlyAnswer = { delivered: false };

/** An early ask: its answer to come, and that answer at once once it has come. */
export interface EarlyRequest {
  readonly answer: Promise<EarlyAnswer>;
  /** The answer once it came, so a page that starts later need not wait a turn for it. */
  readonly settled: () => EarlyAnswer | undefined;
}

export function trackEarly(answer: Promise<EarlyAnswer>): EarlyRequest {
  let landed: EarlyAnswer | undefined;
  void answer.then((value) => {
    landed = value;
  });
  return { answer, settled: () => landed };
}

export function sendEarly<T extends MessageType>(
  type: T,
  payload: RequestPayload<T>,
): Promise<EarlyAnswer> {
  try {
    return browser.runtime.sendMessage({ type, payload }).then(
      (answer: unknown): EarlyAnswer => ({ delivered: true, answer }),
      () => NOT_DELIVERED,
    );
  } catch {
    return Promise.resolve(NOT_DELIVERED);
  }
}
