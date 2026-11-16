// The tab to save as a link (T7.17, T7.18, FR-17, PRD 3.2, 3.10). Only the background reads it,
// and only after a user gesture: the popup's `activeTab` grant, or a context menu click that
// leaves `capture.pending` for two minutes. `capture/activeTab` answers extension pages only (the
// popup and `dashboard.html#/capture`); the pending capture comes first, so when `#/capture` asks,
// the dashboard tab itself is never what gets saved. Every candidate passes the one link schema:
// http and https only, no credentials, at most 2,048 characters; a tab without the grant has no
// URL and cannot be saved. Nothing is fetched. Security review M2: the pending capture lives in
// storage.session (memory only, gone when the browser exits, and kept from content scripts by
// default in Chrome), or in storage.local where a browser lacks it, cleared on every start and
// update; an expiry further ahead than two minutes is refused; and token-like parts of the URL
// leave before anything is kept (url-hygiene.ts), which the answer reports as `stripped`. D60,
// security review M2: so do those of a tab title that is an address (Chrome's name for a page
// without a title), and a title whose address has a user or a password becomes the host.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import { logger } from '@/shared/logger';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  LINK_TITLE_MAX,
  LINK_URL_MAX,
  cleanLinkTitle,
  linkHost,
  normalizeLinkTitle,
  normalizeLinkUrl,
  titleAddress,
} from './link-schema';
import { stripSecretParts } from './url-hygiene';

export const CAPTURE_PENDING_KEY = 'capture.pending';
export const CAPTURE_TTL_MS = 2 * 60_000;

export interface CaptureCandidate {
  readonly url: string;
  readonly title: string;
  /** Token-like parts were taken out of the URL (security review M2, L10). */
  readonly stripped: boolean;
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

/** The storage areas a capture may use; older browsers have no `session`. */
interface CaptureAreas {
  readonly local: CaptureStorage;
  readonly session?: CaptureStorage;
}

export interface CaptureDeps {
  readonly clock?: Clock;
  readonly activeTabs?: ActiveTabQuery;
  /** storage.session where the browser has it, else storage.local. */
  readonly storage?: CaptureStorage;
}

const pendingSchema = z.strictObject({
  url: z.string().max(LINK_URL_MAX),
  title: z.string().max(LINK_TITLE_MAX),
  stripped: z.boolean().default(false),
  expiresAt: z.number().int().nonnegative(),
});

function pendingArea(deps: CaptureDeps): CaptureStorage {
  if (deps.storage !== undefined) {
    return deps.storage;
  }
  const areas: CaptureAreas = browser.storage;
  return areas.session ?? areas.local;
}

/**
 * D60, security review M2: a tab title that is an address, without the parts that leave a URL;
 * the host of `url` when its address has a user or a password; every other title as it is.
 */
function capturedTitle(title: string, url: string): string {
  const address = titleAddress(title);
  if (address === null) {
    return title;
  }
  if (address.username !== '' || address.password !== '') {
    return linkHost(url);
  }
  const clean = stripSecretParts(address.href);
  return clean.stripped ? clean.url : title;
}

/** A tab's URL and title as a link: normalized, without secrets, or why it cannot be saved. */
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
  const clean = stripSecretParts(normalized.data);
  // The whole title is read first: a cut could leave a token too short to be taken for one.
  const cut = capturedTitle(cleanLinkTitle(title ?? ''), clean.url).slice(0, LINK_TITLE_MAX);
  const named = normalizeLinkTitle(cut, clean.url);
  return ok({ url: clean.url, title: named.success ? named.data : '', stripped: clean.stripped });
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
  await pendingArea(deps).set({ [CAPTURE_PENDING_KEY]: { ...capture.data, expiresAt } });
  return ok(undefined);
}

/**
 * The pending capture, removed on this first read; null when none, broken, expired, or set to
 * expire further ahead than two minutes (security review M2, like the sync lock's lease).
 */
export async function takePendingCapture(deps: CaptureDeps): Promise<CaptureCandidate | null> {
  const area = pendingArea(deps);
  const stored: unknown = (await area.get(CAPTURE_PENDING_KEY))[CAPTURE_PENDING_KEY];
  if (stored === undefined) {
    return null;
  }
  await area.remove(CAPTURE_PENDING_KEY);
  const parsed = pendingSchema.safeParse(stored);
  const now = (deps.clock ?? systemClock).now();
  if (
    !parsed.success ||
    parsed.data.expiresAt < now ||
    parsed.data.expiresAt > now + CAPTURE_TTL_MS
  ) {
    return null;
  }
  const capture = toCapture(parsed.data.url, parsed.data.title);
  return capture.success
    ? { ...capture.data, stripped: capture.data.stripped || parsed.data.stripped }
    : null;
}

/**
 * Security review M2: a capture never outlives the browser session. Where storage.session is
 * missing it waits in storage.local, so every browser start and every install or update clears
 * it there; with storage.session this also removes one an older build left.
 */
export function listenForCaptureCleanup(local: CaptureStorage = browser.storage.local): void {
  const clear = (): void => {
    void local.remove(CAPTURE_PENDING_KEY).catch(() => {
      logger.warn('A pending capture could not be cleared.');
    });
  };
  browser.runtime.onStartup.addListener(clear);
  browser.runtime.onInstalled.addListener(clear);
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
