// The types of the messages the background receives, for the E2E specs: a listener added in the
// service worker keeps the type of each message, beside the extension's own router (it answers
// nothing, so the router still answers). Security review LOW-1: a refused click must send no
// `annotations/get`.
import type { Worker } from '@playwright/test';

interface WorkerScope {
  readonly chrome: {
    readonly runtime: {
      readonly onMessage: { readonly addListener: (listener: (message: unknown) => void) => void };
    };
  };
  roMessageTypes?: readonly string[];
}

/** Starts keeping the types; the answer reads the ones received so far. */
export async function recordMessageTypes(
  worker: Worker,
): Promise<() => Promise<readonly string[]>> {
  await worker.evaluate(() => {
    const scope = globalThis as unknown as WorkerScope;
    scope.chrome.runtime.onMessage.addListener((message) => {
      const type =
        typeof message === 'object' && message !== null && 'type' in message
          ? String(message.type)
          : '';
      // eslint-disable-next-line functional/immutable-data -- the worker's record for the spec.
      scope.roMessageTypes = [...(scope.roMessageTypes ?? []), type];
    });
  });
  return () => worker.evaluate(() => (globalThis as unknown as WorkerScope).roMessageTypes ?? []);
}
