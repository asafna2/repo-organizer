import { describe, expect, it } from 'vitest';
import {
  GitHubAuthError,
  GitHubGraphQLError,
  GitHubHttpError,
  GitHubNetworkError,
  GitHubNotModifiedError,
  GitHubRateLimitError,
  GitHubSecondaryRateLimitError,
  GitHubValidationError,
  type GitHubApiError,
} from '@/features/github-api/errors';
import { githubFailure, type ActionFailure } from './star-repo';

// Review L4: each refusal of GitHub to an action of the user has its own message; a rate limit
// carries the time to try again, which the UI shows in its own locale.

const cases: readonly (readonly [string, GitHubApiError, ActionFailure])[] = [
  [
    'an unexpected status',
    new GitHubHttpError(422),
    { messageKey: 'errors.saved.starFailed', params: { status: 422 } },
  ],
  [
    'the rate limit',
    new GitHubRateLimitError(1_800_000),
    { messageKey: 'errors.saved.rateLimit', retryAt: 1_800_000 },
  ],
  [
    'a secondary rate limit',
    new GitHubSecondaryRateLimitError(60_000, 3),
    { messageKey: 'errors.saved.secondaryRateLimit' },
  ],
  ['a network failure', new GitHubNetworkError(false), { messageKey: 'errors.saved.network' }],
  ['a refused token', new GitHubAuthError(), { messageKey: 'errors.github.auth' }],
  [
    'an answer of the wrong shape',
    new GitHubValidationError(['id']),
    { messageKey: 'errors.github.validation' },
  ],
  ['GraphQL errors', new GitHubGraphQLError(['FORBIDDEN']), { messageKey: 'errors.saved.github' }],
  ['any other answer', new GitHubNotModifiedError(null), { messageKey: 'errors.saved.github' }],
];

describe('githubFailure', () => {
  it.each(cases)('maps %s to its own message', (_, error, failure) => {
    expect(githubFailure(error, 'errors.saved.starFailed')).toEqual(failure);
  });
});
