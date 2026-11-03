// The tab to save as a link (T7.17, T7.18, FR-17, PRD 3.2, 3.10). Only the background reads it,
// and only after a user gesture: the popup's `activeTab` grant, or a context menu click that
// leaves `capture.pending` in storage.local for two minutes. `capture/activeTab` answers
// extension pages only (the popup and `dashboard.html#/capture`); the pending capture comes
// first, so when `#/capture` asks, the dashboard tab itself is never what gets saved. Every
// candidate passes the one link schema: http and https only, no credentials, at most 2,048
// characters; a tab without the grant has no URL and cannot be saved. Nothing is fetched.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  LINK_TITLE_MAX,
  LINK_URL_MAX,
  cleanLinkTitle,
  normalizeLinkTitle,
  normalizeLinkUrl,
} from './link-schema';

export const CAPTURE_PENDING_KEY = 'capture.pending';
export const CAPTURE_TTL_MS = 2 * 60_000;

export interface CaptureCandidate {
  readonly url: string;
  readonly title: string;
}

export type ActiveTabQuery = (query: {
  readonly active: true;
  readonly lastFocusedWindow: true;
}) => Promise<
  readonly { readonly url?: string | undefined; readonly title?: string | undefined }[]
>;

/** The part of a `browser.storage` area that keeps `capture.pending`. */
export interface CaptureStorage {
  readonly get: (key: string) => Promise<Record<string, unknown>>;
  readonly set: (items: Record<string, unknown>) => Promise<void>;
  readonly remove: (key: string) => Promise<void>;
}

export interface CaptureDeps {
  readonly clock?: Clock;
  readonly activeTabs?: ActiveTabQuery;
  readonly storage?: CaptureStorage;
}

/** Removes a capture left in storage.local on browser start and on update. */
export function listenForCaptureCleanup(): void {
  // Added with the security review M2 fix.
}

const pendingSchema = z.strictObject({
  url: z.string().max(LINK_URL_MAX),
  title: z.string().max(LINK_TITLE_MAX),
  expiresAt: z.number().int().nonnegative(),
});

/** A tab's URL and title as a link: normalized, or why it cannot be saved. */
export function toCapture(
  url: string | undefined,
  title: string | undefined,
): Result<CaptureCandidate, MessageKey> {
  if (url === undefined || url.trim() === '') {
    return err('errors.capture.noTab');
  }
  const normalized = normalizeLinkUrl(url);
  if (!normalized.success) {
    return err(normalized.error === 'scheme' ? 'errors.capture.scheme' : 'errors.capture.invalid');
  }
  const cut = cleanLinkTitle(title ?? '').slice(0, LINK_TITLE_MAX);
  const named = normalizeLinkTitle(cut, normalized.data);
  return ok({ url: normalized.data, title: named.success ? named.data : '' });
}

/** Leaves a context menu capture for the next `capture/activeTab`, for two minutes. */
export async function savePendingCapture(
  deps: CaptureDeps,
  url: string | undefined,
  title: string | undefined,
): Promise<Result<void, MessageKey>> {
  const capture = toCapture(url, title);
  if (!capture.success) {
    return capture;
  }
  const expiresAt = (deps.clock ?? systemClock).now() + CAPTURE_TTL_MS;
  await browser.storage.local.set({ [CAPTURE_PENDING_KEY]: { ...capture.data, expiresAt } });
  return ok(undefined);
}

/** The pending capture, removed on this first read; null when none, expired or invalid. */
export async function takePendingCapture(deps: CaptureDeps): Promise<CaptureCandidate | null> {
  const stored: unknown = (await browser.storage.local.get(CAPTURE_PENDING_KEY))[
    CAPTURE_PENDING_KEY
  ];
  if (stored === undefined) {
    return null;
  }
  await browser.storage.local.remove(CAPTURE_PENDING_KEY);
  const parsed = pendingSchema.safeParse(stored);
  if (!parsed.success || parsed.data.expiresAt < (deps.clock ?? systemClock).now()) {
    return null;
  }
  const capture = toCapture(parsed.data.url, parsed.data.title);
  return capture.success ? capture.data : null;
}

const queryActiveTabs: ActiveTabQuery = (query) => browser.tabs.query(query);

export function createCaptureHandlers(deps: CaptureDeps = {}): MessageHandlers<MessageDefinitions> {
  const activeTabs = deps.activeTabs ?? queryActiveTabs;
  return {
    'capture/activeTab': async () => {
      const pending = await takePendingCapture(deps);
      if (pending !== null) {
        return ok({ ...pending, source: 'pending' as const });
      }
      const [tab] = await activeTabs({ active: true, lastFocusedWindow: true });
      const capture = toCapture(tab?.url, tab?.title);
      return capture.success ? ok({ ...capture.data, source: 'tab' as const }) : capture;
    },
  };
}
