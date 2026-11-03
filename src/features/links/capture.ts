// The tab to save as a link (T7.17, FR-17). Stub: specified by capture.test.ts.
import type { MessageKey } from '@/shared/i18n/en';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, type Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';

export const CAPTURE_PENDING_KEY = 'capture.pending';
export const CAPTURE_TTL_MS = 2 * 60_000;

export interface CaptureCandidate {
  readonly url: string;
  readonly title: string;
}

export type ActiveTabQuery = (query: {
  readonly active: true;
  readonly lastFocusedWindow: true;
}) => Promise<readonly { readonly url?: string; readonly title?: string }[]>;

export interface CaptureDeps {
  readonly clock?: Clock;
  readonly activeTabs?: ActiveTabQuery;
}

export const toCapture: (
  url: string | undefined,
  title: string | undefined,
) => Result<CaptureCandidate, MessageKey> = () => err('errors.capture.invalid');
export const savePendingCapture: (
  deps: CaptureDeps,
  url: string | undefined,
  title: string | undefined,
) => Promise<Result<void, MessageKey>> = () => Promise.resolve(err('errors.capture.invalid'));
export const takePendingCapture: (deps: CaptureDeps) => Promise<CaptureCandidate | null> = () =>
  Promise.resolve(null);
export const createCaptureHandlers: (
  deps?: CaptureDeps,
) => MessageHandlers<MessageDefinitions> = () => ({});
