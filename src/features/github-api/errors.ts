// Typed failures of the GitHub client (PRD 3.5, "errors"). Each carries a stable `code`, the i18n
// key the UI shows (`messageKey`) and the details needed to recover. Messages are static English
// for logs: an error never holds the token, a request header, a URL or a response body.
import type { MessageKey } from '@/shared/i18n/en';

export type GitHubErrorCode =
  | 'auth'
  | 'rate-limit'
  | 'secondary-rate-limit'
  | 'not-modified'
  | 'network'
  | 'validation'
  | 'http'
  | 'graphql';

export abstract class GitHubApiError extends Error {
  abstract readonly code: GitHubErrorCode;
  abstract readonly messageKey: MessageKey;
}

/** 401: the token is wrong, expired or revoked. Syncs stop; local data stays (PRD 3.5). */
export class GitHubAuthError extends GitHubApiError {
  override readonly name = 'GitHubAuthError';
  readonly code = 'auth';
  readonly messageKey = 'errors.github.auth';

  constructor() {
    super('GitHub rejected the token (HTTP 401).');
  }
}

/** 403 or 429 with `x-ratelimit-remaining: 0`: wait until `resetAt` (epoch milliseconds). */
export class GitHubRateLimitError extends GitHubApiError {
  override readonly name = 'GitHubRateLimitError';
  readonly code = 'rate-limit';
  readonly messageKey = 'errors.github.rateLimit';

  constructor(readonly resetAt: number) {
    super('The GitHub rate limit is used up until it resets.');
  }
}

/** A secondary rate limit: retry after `retryAfterMs`; `attempts` counts the tries so far. */
export class GitHubSecondaryRateLimitError extends GitHubApiError {
  override readonly name = 'GitHubSecondaryRateLimitError';
  readonly code = 'secondary-rate-limit';
  readonly messageKey = 'errors.github.secondaryRateLimit';

  constructor(
    readonly retryAfterMs: number,
    readonly attempts: number,
  ) {
    super('GitHub asked to slow down (secondary rate limit).');
  }
}

/** 304 to a conditional request: the page has not changed since `etag`. */
export class GitHubNotModifiedError extends GitHubApiError {
  override readonly name = 'GitHubNotModifiedError';
  readonly code = 'not-modified';
  readonly messageKey = 'errors.github.notModified';

  constructor(readonly etag: string | null) {
    super('GitHub reports no change since the last request (HTTP 304).');
  }
}

/** The request did not complete: offline, DNS or TLS failure, or `aborted` by the caller. */
export class GitHubNetworkError extends GitHubApiError {
  override readonly name = 'GitHubNetworkError';
  readonly code = 'network';
  readonly messageKey = 'errors.github.network';

  constructor(readonly aborted: boolean) {
    super(aborted ? 'The GitHub request was aborted.' : 'GitHub could not be reached.');
  }
}

/** A response, or a URL to request, of an unexpected shape. `paths` names fields, not values. */
export class GitHubValidationError extends GitHubApiError {
  override readonly name = 'GitHubValidationError';
  readonly code = 'validation';
  readonly messageKey = 'errors.github.validation';

  constructor(readonly paths: readonly string[]) {
    super('GitHub data failed validation.');
  }
}

/**
 * Any other unexpected status: 403 without a rate limit (a missing permission), 404, 422, 5xx.
 * Security review LOW-3 (round 3): `rateRemaining` is the answer's `x-ratelimit-remaining`, so a
 * caller that watches the window sees it after a failure too; null when not sent.
 */
export class GitHubHttpError extends GitHubApiError {
  override readonly name = 'GitHubHttpError';
  readonly code = 'http';
  readonly messageKey = 'errors.github.http';

  constructor(
    readonly status: number,
    readonly rateRemaining: number | null = null,
  ) {
    super(`GitHub answered with HTTP ${String(status)}.`);
  }
}

/**
 * GraphQL (T3.24): an HTTP 200 answer whose `errors` leave no usable data, or errors that are
 * not about one requested item. Nothing is changed (PRD 3.5). `types` are GitHub's error types
 * (`NOT_FOUND`, `FORBIDDEN`, ...), never the messages, which may name private repositories.
 */
export class GitHubGraphQLError extends GitHubApiError {
  override readonly name = 'GitHubGraphQLError';
  readonly code = 'graphql';
  readonly messageKey = 'errors.github.graphql';

  constructor(readonly types: readonly string[]) {
    super('GitHub answered the GraphQL request with errors.');
  }
}
