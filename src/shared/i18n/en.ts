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
  // Phase 1, part B: the Catalog theme control and the dashboard demo screen (T1.11, T1.17).
  'app.shortName': 'Repo Organizer',
  'theme.legend': 'Theme',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.system': 'System',
  'demo.title': 'Sample cards',
  'demo.subtitle': 'This is how your repositories will look after the first sync.',
  'demo.folder.research': 'Research',
  'demo.folder.tools': 'Tools',
  'demo.noFolder': 'No folder',
  'demo.repo.organizer': 'Tags, folders, notes and follow-up dates for starred and owned repos.',
  'demo.repo.dotfiles': 'Shell, editor and terminal settings, kept in one place.',
  'demo.repo.tokens': 'Design tokens and type scales for the Catalog style.',
  'demo.tag.extension': 'browser-extension',
  'demo.tag.toTry': 'to-try',
  'demo.tag.selfHosted': 'self-hosted',
  'demo.tag.ui': 'ui-inspiration',
  'demo.due.today': 'Today',
  'demo.starred': {
    one: 'Starred 1 day ago',
    other: 'Starred {count} days ago',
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
  // Phase 2, part B: the corpus sync (T2.10, T2.12).
  'errors.sync.storage':
    'The repositories could not be saved in this browser. Sync tries again later; nothing was lost.',
  'errors.sync.noToken': 'Connect a GitHub token first, then sync.',
  // Phase 3, part A: the user data stores (tags, notes, links, saved repositories). Their typed
  // errors carry these keys as `messageKey`.
  'errors.userData.storage': 'The change could not be saved in this browser. Try again.',
  'errors.userData.invalid': 'The change could not be saved: its data has an unexpected format.',
  'errors.tags.empty': 'Type a name for the tag.',
  'errors.tags.tooLong': 'A tag name can have up to {max} characters.',
  'errors.tags.exists': 'A tag with this name already exists.',
  'errors.tags.mergeSuggested': 'A tag named {name} already exists. Merge the two tags?',
  'errors.tags.notFound': 'This tag no longer exists.',
  'errors.tags.sameTag': 'A tag cannot be merged into itself.',
  'errors.notes.tooLong': 'A note can have up to {max} characters.',
  'errors.links.empty': 'Paste or type a link.',
  'errors.links.invalid': 'This is not a web address.',
  'errors.links.scheme': 'Only links that start with http or https can be saved.',
  'errors.links.credentials': 'Links with a user name or a password cannot be saved.',
  'errors.links.tooLong': 'A link can have up to {max} characters.',
  'errors.links.titleTooLong': 'A link title can have up to {max} characters.',
  'errors.links.limit': 'A repository or a folder can have up to {max} links.',
  'errors.links.duplicate': 'This link is already saved here.',
  'errors.links.notFound': 'This link no longer exists.',
  'errors.saved.alreadySourced':
    'This repository is already starred or yours, so there is no need to save it.',
  'errors.saved.notSaved': 'This repository is not saved in the extension.',
} as const satisfies MessageCatalog;

export type MessageKey = keyof typeof en;

/** The type every catalog satisfies: a missing or extra key is a compile error. */
export type Messages = CatalogShape<typeof en>;
