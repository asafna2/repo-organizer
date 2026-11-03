import type { MessageKey } from '@/shared/i18n/en';

export type GitHubErrorCode =
  | 'auth'
  | 'rate-limit'
  | 'secondary-rate-limit'
  | 'not-modified'
  | 'network'
  | 'validation'
  | 'http';

export abstract class GitHubApiError extends Error {
  abstract readonly code: GitHubErrorCode;
  abstract readonly messageKey: MessageKey;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export class GitHubAuthError extends GitHubApiError {
  readonly code = 'auth';
  readonly messageKey = 'errors.github.auth';
  constructor() {
    super();
    notImplemented();
  }
}

export class GitHubRateLimitError extends GitHubApiError {
  readonly code = 'rate-limit';
  readonly messageKey = 'errors.github.rateLimit';
  constructor(readonly resetAt: number) {
    super();
    notImplemented();
  }
}

export class GitHubSecondaryRateLimitError extends GitHubApiError {
  readonly code = 'secondary-rate-limit';
  readonly messageKey = 'errors.github.secondaryRateLimit';
  constructor(
    readonly retryAfterMs: number,
    readonly attempts: number,
  ) {
    super();
    notImplemented();
  }
}

export class GitHubNotModifiedError extends GitHubApiError {
  readonly code = 'not-modified';
  readonly messageKey = 'errors.github.notModified';
  constructor(readonly etag: string | null) {
    super();
    notImplemented();
  }
}

export class GitHubNetworkError extends GitHubApiError {
  readonly code = 'network';
  readonly messageKey = 'errors.github.network';
  constructor(readonly aborted: boolean) {
    super();
    notImplemented();
  }
}

export class GitHubValidationError extends GitHubApiError {
  readonly code = 'validation';
  readonly messageKey = 'errors.github.validation';
  constructor(readonly paths: readonly string[]) {
    super();
    notImplemented();
  }
}

export class GitHubHttpError extends GitHubApiError {
  readonly code = 'http';
  readonly messageKey = 'errors.github.http';
  constructor(readonly status: number) {
    super();
    notImplemented();
  }
}
