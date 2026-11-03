export interface RateLimitInfo {
  readonly limit: number | null;
  readonly remaining: number | null;
  readonly used: number | null;
  readonly resetAt: number | null;
  readonly resource: string | null;
}

export type LimitKind = 'primary' | 'secondary';

export const SECONDARY_BACKOFF_MS: readonly number[] = [];

export function readRateLimit(headers: Headers): RateLimitInfo {
  throw new Error(`not implemented: ${String(headers.has('x'))}`);
}

export function retryAfterMs(headers: Headers, now: number): number | null {
  throw new Error(`not implemented: ${String(headers.has('x'))} ${String(now)}`);
}

export function secondaryBackoffMs(attempt: number, retryAfter: number | null): number {
  throw new Error(`not implemented: ${String(attempt)} ${String(retryAfter)}`);
}

export function classifyLimit(
  status: number,
  headers: Headers,
  message: string | null,
): LimitKind | null {
  throw new Error(
    `not implemented: ${String(status)} ${String(headers.has('x'))} ${String(message)}`,
  );
}
