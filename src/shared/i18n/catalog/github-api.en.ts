// Errors of the GitHub client (Phase 2) and of the GraphQL refresh (T3.24). Error values carry
// these keys as `messageKey`, never raw text or a token.
import type { MessageCatalog } from '../types';

export const githubApiEn = {
  'errors.github.auth':
    'GitHub did not accept the token. It may be wrong, expired or revoked. Your local data is safe.',
  'errors.github.rateLimit': 'GitHub’s request limit was reached. Sync continues after {time}.',
  'errors.github.secondaryRateLimit':
    'GitHub asked to slow down. Sync tries again in a few minutes.',
  'errors.github.notModified': 'Nothing changed on GitHub since the last check.',
  'errors.github.network':
    'GitHub could not be reached. Check the connection; sync tries again automatically.',
  'errors.github.validation': 'GitHub sent data in an unexpected format. It was not saved.',
  'errors.github.http': 'GitHub answered with an error (status {status}).',
  'errors.github.graphql':
    'GitHub answered with an error. Nothing was changed; the refresh tries again later.',
} as const satisfies MessageCatalog;
