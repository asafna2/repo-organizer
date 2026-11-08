// Rate limit headers and the primary/secondary distinction (PRD 3.5; GitHub's documented rules):
// 403 or 429 with `x-ratelimit-remaining: 0` is the primary limit (wait for `x-ratelimit-reset`);
// otherwise `retry-after`, GitHub's "secondary rate limit" message or a 429 is a secondary limit.

export interface RateLimitInfo {
  readonly limit: number | null;
  readonly remaining: number | null;
  readonly used: number | null;
  /** When the window resets, in epoch milliseconds (`x-ratelimit-reset` is in seconds). */
  readonly resetAt: number | null;
  /** `core`, `search`, `graphql`, ... */
  readonly resource: string | null;
}

export type LimitKind = 'primary' | 'secondary';

/** PRD 3.5: without `retry-after`, wait 1, 2 and then 4 minutes (A28). */
export const SECONDARY_BACKOFF_MS: readonly number[] = [60_000, 120_000, 240_000];

/** The longest wait `retry-after` may ask for; a longer one is broken or hostile (security L2). */
export const MAX_RETRY_AFTER_MS = 15 * 60_000;

const SECONDARY_MESSAGE = /secondary rate limit/i;
// At most 10 digits: a larger count or epoch would break the run's bookkeeping (security L2).
const DIGITS = /^\d{1,10}$/;

function countHeader(headers: Headers, name: string): number | null {
  const raw = headers.get(name)?.trim();
  return raw !== undefined && DIGITS.test(raw) ? Number(raw) : null;
}

export function readRateLimit(headers: Headers): RateLimitInfo {
  const reset = countHeader(headers, 'x-ratelimit-reset');
  return {
    limit: countHeader(headers, 'x-ratelimit-limit'),
    remaining: countHeader(headers, 'x-ratelimit-remaining'),
    used: countHeader(headers, 'x-ratelimit-used'),
    resetAt: reset === null ? null : reset * 1000,
    resource: headers.get('x-ratelimit-resource'),
  };
}

/** `retry-after` (seconds or an HTTP date) as milliseconds from `now`; null when absent. */
export function retryAfterMs(headers: Headers, now: number): number | null {
  const raw = headers.get('retry-after')?.trim();
  if (raw === undefined || raw === '') {
    return null;
  }
  if (DIGITS.test(raw)) {
    return Math.min(Number(raw) * 1000, MAX_RETRY_AFTER_MS);
  }
  const date = Date.parse(raw);
  return Number.isNaN(date) ? null : Math.min(Math.max(0, date - now), MAX_RETRY_AFTER_MS);
}

/** The wait before retry number `attempt` (0-based) after a secondary limit. */
export function secondaryBackoffMs(attempt: number, retryAfter: number | null): number {
  if (retryAfter !== null) {
    return retryAfter;
  }
  const last = SECONDARY_BACKOFF_MS.length - 1;
  return SECONDARY_BACKOFF_MS[Math.min(Math.max(attempt, 0), last)] ?? 240_000;
}

export function classifyLimit(
  status: number,
  headers: Headers,
  message: string | null,
): LimitKind | null {
  if (status !== 403 && status !== 429) {
    return null;
  }
  if (countHeader(headers, 'x-ratelimit-remaining') === 0) {
    return 'primary';
  }
  const secondaryText = message !== null && SECONDARY_MESSAGE.test(message);
  return headers.has('retry-after') || status === 429 || secondaryText ? 'secondary' : null;
}
