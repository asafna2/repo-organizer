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
  // Phase 3, part B: export and import (FR-05, T3.10-T3.12, T3.21) and the GraphQL refresh of
  // saved repositories (T3.24). An import error names the record by `{collection}` (one of the
  // `export.collection.*` labels), `{number}` (1-based) and `{id}`, never by its content.
  'errors.github.graphql':
    'GitHub answered with an error. Nothing was changed; the refresh tries again later.',
  'errors.export.storage':
    'Your data could not be read in this browser, so no export file was made. Try again.',
  'errors.export.invalidData':
    'Some of the {collection} have an unexpected format, so no export file was made.',
  'errors.import.tooLarge':
    'The file is larger than {max} MB, so it was not imported. Nothing was changed.',
  'errors.import.notJson':
    'The file is not a valid JSON file, so it was not imported. Nothing was changed.',
  'errors.import.notExport':
    'The file is not a Repo Organizer export, so it was not imported. Nothing was changed.',
  'errors.import.malformed':
    'The export file is incomplete or damaged, so it was not imported. Nothing was changed.',
  'errors.import.futureVersion':
    'The file comes from a newer version of the extension (format {version}). Update the extension and try again. Nothing was changed.',
  'errors.import.invalidRecord':
    'The file was not imported: item {number} of the {collection} (id {id}) is not valid. Nothing was changed.',
  'errors.import.forbiddenLink':
    'The file was not imported: link {number} (id {id}) is not an http or https address. Nothing was changed.',
  'errors.import.duplicateRecord':
    'The file was not imported: item {number} of the {collection} (id {id}) appears twice. Nothing was changed.',
  'errors.import.unsupportedContent':
    'The file has {collection}, which this version cannot import yet. Nothing was changed.',
  'errors.import.storage':
    'The import could not be saved in this browser. Nothing was changed. Try again.',
  'errors.import.backupNotFound': 'This import can no longer be undone: its backup is gone.',
  'export.collection.repoRefs': 'repository references',
  'export.collection.tags': 'tags',
  'export.collection.repoTags': 'tags on repositories',
  'export.collection.notes': 'notes',
  'export.collection.followUps': 'follow-up dates',
  'export.collection.folders': 'folders',
  'export.collection.folderItems': 'repositories in folders',
  'export.collection.links': 'links',
  'export.collection.savedRepos': 'saved repositories',
  'export.collection.importBatches': 'owner-page imports',
  // Phase 4, part A: folders, the folder tree and the read import of GitHub Lists (T4.03-T4.18).
  // A folder error fills `{name}` with the sibling that has the name, and `{max}` with a limit.
  'errors.folders.empty': 'Type a name for the folder.',
  'errors.folders.tooLong': 'A folder name can have up to {max} characters.',
  'errors.folders.descriptionTooLong': 'A folder description can have up to {max} characters.',
  'errors.folders.duplicateName': 'A folder named {name} is already in this place.',
  'errors.folders.tooDeep': 'Folders can be nested up to {max} levels deep.',
  'errors.folders.intoItself': 'A folder cannot move into itself or into one of its subfolders.',
  'errors.folders.parentNotFound': 'The folder to put it in no longer exists.',
  'errors.folders.notFound': 'This folder no longer exists.',
  'errors.import.invalidTree':
    'The file was not imported: folder {number} (id {id}) breaks the folder tree (a loop, more than 4 levels, a missing parent or two subfolders with one name). Nothing was changed.',
  'errors.lists.noAccess':
    'This token cannot read your GitHub Lists, so none were imported. Importing Lists needs a classic token with the user scope.',
  // Phase 5, part A: follow-up dates and reminders (FR-08, T5.04-T5.06). The store's typed errors
  // carry the `errors.followUps.*` keys; the notifications fill `{name}` with `owner/name`.
  'errors.followUps.notFound': 'This repository has no follow-up date.',
  'errors.followUps.notOpen': 'This follow-up is already done.',
  'errors.followUps.invalidDate': 'This is not a valid date.',
  'errors.followUps.inThePast': 'Pick a time in the future.',
  'errors.followUps.reasonTooLong': 'A follow-up reason can have up to {max} characters.',
  'errors.followUps.permission':
    'Notifications could not be turned on in this browser. Due follow-ups still show on the extension icon.',
  'followUps.notification.title': 'Follow-up: {name}',
  'followUps.notification.message': 'Time to come back to this repository.',
  'followUps.notification.summaryTitle': {
    one: '1 follow-up is due',
    other: '{count} follow-ups are due',
  },
  'followUps.notification.summaryMessage': '{names} and more are waiting in the follow-up view.',
  'followUps.notification.unknownRepo': 'Repository {id}',
} as const satisfies MessageCatalog;

export type MessageKey = keyof typeof en;

/** The type every catalog satisfies: a missing or extra key is a compile error. */
export type Messages = CatalogShape<typeof en>;
