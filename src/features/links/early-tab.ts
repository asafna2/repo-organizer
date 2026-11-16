// Perf (2026-11-12, the user's report of a slow popup, often with an inactive service worker): the
// popup's first, small script asks for the tab before the rest of the popup loads, so the service
// worker starts meanwhile. It is the same `capture/activeTab` as before (its payload is empty), so
// the background checks the sender and answers as it did; the popup checks the answer once its
// schemas are there (client.ts answerOfEarly). Kept apart from the client, which brings them.
import { sendEarly, type EarlyAnswer } from '@/shared/messaging/early-request';

export function askTabEarly(): Promise<EarlyAnswer> {
  return sendEarly('capture/activeTab', {});
}
