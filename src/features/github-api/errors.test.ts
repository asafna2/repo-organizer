import { describe, expect, it } from 'vitest';
import {
  GitHubApiError,
  GitHubAuthError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubNotModifiedError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  GitHubValidationError,
} from './errors';

describe('GitHub API errors', () => {
  it.each([
    [new GitHubAuthError(), 'GitHubAuthError', 'auth', 'errors.github.auth'],
    [
      new GitHubRateLimitError(1_900_000_000_000),
      'GitHubRateLimitError',
      'rate-limit',
      'errors.github.rateLimit',
    ],
    [
      new GitHubSecondaryRateLimitError(60_000, 1),
      'GitHubSecondaryRateLimitError',
      'secondary-rate-limit',
      'errors.github.secondaryRateLimit',
    ],
    [
      new GitHubNotModifiedError('"etag-1"'),
      'GitHubNotModifiedError',
      'not-modified',
      'errors.github.notModified',
    ],
    [new GitHubNetworkError(false), 'GitHubNetworkError', 'network', 'errors.github.network'],
    [
      new GitHubValidationError(['id']),
      'GitHubValidationError',
      'validation',
      'errors.github.validation',
    ],
    [new GitHubHttpError(500), 'GitHubHttpError', 'http', 'errors.github.http'],
  ])('%s has a name, a code and an i18n message key', (error, name, code, messageKey) => {
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(GitHubApiError);
    expect(error.name).toBe(name);
    expect(error.code).toBe(code);
    expect(error.messageKey).toBe(messageKey);
    expect(error.message).not.toBe('');
  });

  it('carry the details a caller needs to recover', () => {
    expect(new GitHubRateLimitError(1_900_000_000_000).resetAt).toBe(1_900_000_000_000);
    expect(new GitHubSecondaryRateLimitError(3000, 2)).toMatchObject({
      retryAfterMs: 3000,
      attempts: 2,
    });
    expect(new GitHubNotModifiedError(null).etag).toBeNull();
    expect(new GitHubNetworkError(true).aborted).toBe(true);
    expect(new GitHubValidationError(['repo.id']).paths).toEqual(['repo.id']);
    expect(new GitHubHttpError(404).status).toBe(404);
  });

  it('serialize to plain details only', () => {
    expect(JSON.parse(JSON.stringify(new GitHubHttpError(422)))).toEqual({
      name: 'GitHubHttpError',
      code: 'http',
      messageKey: 'errors.github.http',
      status: 422,
      rateRemaining: null,
    });
  });

  // Security review LOW-3 (round 3): a failed answer still says how much of the window is left.
  it('keep the remaining requests of a failed answer', () => {
    expect(new GitHubHttpError(404, 4321).rateRemaining).toBe(4321);
  });
});
