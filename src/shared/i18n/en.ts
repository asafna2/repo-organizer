// The English catalog is the source of truth for message keys: every other catalog must have
// exactly these keys (see `Messages`). Wording follows the design canvas (Main.dc.html).
import type { CatalogShape, MessageCatalog } from './types';

export const en = {
  'app.name': 'Repo Organizer for GitHub',
  'app.tagline': 'Stars and repos, in one place',
  'app.version': 'Version {version}',
  'app.privacy': 'No server and no analytics. All tags, notes and dates stay in your browser.',
  'dashboard.placeholder.title': 'Your repositories will appear here',
  'dashboard.placeholder.body':
    'Connecting a GitHub token and the first sync arrive in the next phase.',
  'language.toggle.label': 'עב',
  'language.toggle.aria': 'Switch to Hebrew',
  'repos.count': {
    one: '1 repository',
    other: '{count} repositories',
  },
  // Phase 2: errors of the GitHub client, the token and messaging. Error values carry these keys
  // (`messageKey`, or the `error` of a message response), never raw text or a token.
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
  'errors.auth.tokenFormat':
    'This does not look like a GitHub token. Paste the whole token, without spaces.',
  'errors.auth.storage': 'The token could not be saved in this browser. Try again.',
  'errors.messaging.invalid': 'The request was not understood.',
  'errors.messaging.forbidden': 'This page is not allowed to make that request.',
  'errors.messaging.unsupported': 'This action is not available yet.',
  'errors.messaging.unavailable': 'The extension’s background worker did not answer. Try again.',
  'errors.messaging.failed': 'Something went wrong. Try again.',
} as const satisfies MessageCatalog;

export type MessageKey = keyof typeof en;

/** The type every catalog satisfies: a missing or extra key is a compile error. */
export type Messages = CatalogShape<typeof en>;
