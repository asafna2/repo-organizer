// The English catalog is the source of truth for message keys: every other catalog must have
// exactly these keys (see `Messages`). Wording follows the design canvas (Main.dc.html).
import type { CatalogShape, MessageCatalog } from './types';

export const en = {
  'app.name': 'Repo Organizer for GitHub',
  'app.tagline': 'Stars and repos, in one place',
  'app.version': 'Version {version}',
  'app.privacy': 'No server and no analytics. All tags, notes and dates stay in your browser.',
  'language.toggle.label': 'עב',
  'language.toggle.aria': 'Switch to Hebrew',
  'repos.count': {
    one: '1 repository',
    other: '{count} repositories',
  },
  // Phase 1, part B: the Catalog theme control (T1.17). Phase 2 replaced the demo screen.
  'app.shortName': 'Repo Organizer',
  'theme.legend': 'Theme',
  'theme.light': 'Light',
  'theme.dark': 'Dark',
  'theme.system': 'System',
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
  // Phase 2, part C: settings, the dashboard and onboarding (T2.15, T2.16, T2.19).
  'errors.settings.invalid': 'That setting is not available.',
  'errors.settings.storage': 'The setting could not be saved in this browser. Try again.',
  'common.newTab': '(opens in a new tab)',
  'common.none': '—',
  'header.settings': 'Settings',
  'header.library': 'Back to the library',
  'sidebar.label': 'Sidebar',
  'nav.label': 'Library views',
  'nav.library': 'Library',
  'nav.all': 'All',
  'nav.starred': 'Starred',
  'nav.mine': 'Mine',
  'nav.forks': 'Forks',
  'nav.private': 'Private',
  'head.all.title': 'All repositories',
  'head.all.body': 'Your stars and your own repos, including private repos and forks, in one list.',
  'head.starred.title': 'Starred',
  'head.starred.body': 'Other people’s repos you starred, with the date you starred them.',
  'head.mine.title': 'My repositories',
  'head.mine.body': 'Including private repos and forks.',
  'head.forks.title': 'Forks',
  'head.forks.body': 'Copies you keep. Worth checking against upstream.',
  'head.private.title': 'Private',
  'head.private.body': 'Visible only to you.',
  'head.custom.title': 'Filtered repositories',
  'head.custom.body': 'The filters below decide what is shown.',
  'filters.label': 'Filters',
  'filters.language': 'Language',
  'filters.language.any': 'All languages',
  'filters.language.option': '{language} ({count})',
  'filters.fork': 'Forks',
  'filters.archived': 'Archived',
  'filters.private': 'Private',
  'filters.gone': 'Removed from GitHub',
  'filters.tri.any': 'Show',
  'filters.tri.only': 'Only these',
  'filters.tri.exclude': 'Hide',
  'filters.clear': 'Clear filters and search',
  'search.label': 'Search',
  'search.placeholder': 'Search names, descriptions and topics',
  'sort.label': 'Sort',
  'sort.starred': 'Recently starred',
  'sort.pushed': 'Recently updated',
  'sort.name': 'Name',
  'sort.stars': 'Stars',
  'sort.reverse': 'Reverse the order',
  'view.label': 'View',
  'view.cards': 'Cards',
  'view.compact': 'List',
  'grid.label': 'Repositories',
  'card.open': 'Show the details of {name}',
  'card.starred': 'Starred',
  'card.owned': 'Your repo',
  'card.fork': 'fork',
  'card.private': 'private',
  'card.archived': 'archived',
  'card.gone': 'removed',
  'card.stars': {
    one: '1 star',
    other: '{count} stars',
  },
  'card.starredWhen': 'Starred {when}',
  'card.pushedWhen': 'Updated {when}',
  'card.noDescription': 'No description',
  'row.repo': 'Repository',
  'row.language': 'Language',
  'row.stars': 'Stars',
  'row.date': 'Date',
  'empty.title': 'Nothing here',
  'empty.body': 'The current search or filters return no results.',
  'empty.none.title': 'No repositories yet',
  'empty.none.body': 'They appear here as soon as the first sync brings them.',
  'empty.loading': 'Loading your repositories…',
  'details.label': 'Selected repo details',
  'details.close': 'Close the details',
  'details.language': 'Language',
  'details.stars': 'Stars',
  'details.starred': 'Starred',
  'details.pushed': 'Last update',
  'details.topics': 'Topics',
  'details.openGitHub': 'Open on GitHub',
  'sync.label': 'Sync status',
  'sync.never': 'Not synced yet',
  'sync.starting': 'Starting the sync…',
  'sync.running.starred': {
    one: 'Syncing stars: 1 repository so far',
    other: 'Syncing stars: {count} repositories so far',
  },
  'sync.running.owned': {
    one: 'Syncing your repos: 1 repository so far',
    other: 'Syncing your repos: {count} repositories so far',
  },
  'sync.done': 'Synced {when}',
  'sync.retry': 'Tries again {when}',
  'sync.now': 'Sync now',
  'sync.cancel': 'Stop the sync',
  'budget.free': 'API budget: {percent}% free',
  'auth.invalid.title': 'GitHub no longer accepts the token',
  'auth.invalid.body':
    'Syncing has stopped and your local data is safe. Connect a new token to continue.',
  'auth.invalid.action': 'Connect a new token',
  'onboarding.steps': 'Setup steps',
  'onboarding.step.welcome': 'Welcome',
  'onboarding.step.token': 'Access token',
  'onboarding.step.sync': 'First sync',
  'onboarding.step.done': '(completed)',
  'onboarding.welcome.title': 'Your GitHub stars and repos, in one place',
  'onboarding.welcome.body':
    'Repo Organizer keeps every repo you starred and every repo you own in one list you can search and filter, in this browser.',
  'onboarding.start': 'Start',
  'onboarding.token.title': 'Connect to GitHub',
  'onboarding.token.intro':
    'The extension reads your stars and repos directly from {host}, using a personal token that only you create. No server in between.',
  'onboarding.back': 'Back',
  'onboarding.continue': 'Continue to first sync',
  'onboarding.sync.title': 'First sync',
  'onboarding.sync.body':
    'The extension is reading your stars and repos now. A few thousand take about a minute, and you can start browsing right away.',
  'onboarding.sync.open': 'Open the library',
  'token.steps.create': 'Create a fine-grained token on GitHub',
  'token.steps.createLink': 'Open the token creation page',
  'token.steps.access': 'Under {section}, choose {choice}',
  'token.steps.permissions':
    'Select only the permissions in the table, and set an expiration of 90 days or less',
  'token.label': 'Token',
  'token.check': 'Check token',
  'token.checking': 'Checking the token…',
  'token.results': 'Token check result',
  'token.ok': 'Passed',
  'token.off': 'Off',
  'token.result.login': 'Signed in as {login}',
  'token.result.stars': 'Reading your stars and starred dates',
  'token.result.private': 'Your repos, including private ones and forks',
  'token.result.publicOnly':
    'Your public repos and forks. No private repo came back: the token cannot read them, or the account has none.',
  'token.result.starWrite': 'Bulk unstarring: off, you can add it later',
  'token.result.gists': 'Sync across devices: off, you can add it later',
  'perm.title': 'Permissions the extension asks for',
  'perm.permission': 'Permission',
  'perm.access': 'Access',
  'perm.why': 'Used for',
  'perm.optional': 'Optional',
  'perm.starring': 'Read your stars and when you starred each one',
  'perm.repoAccess': 'Include your private repos, not only the public ones',
  'perm.metadata': 'See your repos, including private ones and forks',
  'perm.contents': 'Asked for now, until a test shows whether private repos need it',
  'perm.starWrite': 'Star and unstar in bulk, with a preview and undo (a later version)',
  'perm.gists': 'Sync across devices through a secret Gist of your own (a later version)',
  'privacy.title': 'Privacy',
  'privacy.noServer':
    'No server and no analytics. The extension talks only to the GitHub API, and everything you add stays in this browser.',
  'privacy.tokenTitle': 'How your token is stored',
  'privacy.tokenBody':
    'Your token is stored only in this browser. It is hidden, not secret: it is obscured, but anyone with access to this browser profile can recover it. That is why the extension asks for few permissions and a short expiration.',
  'privacy.never.server': 'Never sent to any server except {host}',
  'privacy.never.export': 'Never included in the JSON export or the Gist',
  'privacy.never.pages': 'Not accessible to the code the extension runs on {host}',
  'privacy.manage': 'Manage and revoke tokens on GitHub',
  'settings.title': 'Settings',
  'settings.appearance': 'Appearance',
  'settings.listMode': 'Dashboard view',
  'settings.language': 'Language',
  'settings.language.he': 'עברית',
  'settings.language.en': 'English',
  'settings.account': 'GitHub account',
  'settings.account.connected': 'Connected as {login}',
  'settings.account.private': 'Private repos: readable',
  'settings.account.publicOnly': 'Private repos: none came back',
  'settings.account.none': 'No token is connected.',
  'settings.account.connect': 'Connect a token',
  'settings.account.replace': 'Replace the token',
  'settings.account.disconnect': 'Disconnect and forget the token',
  'settings.account.disconnected': 'The token was removed from this browser. Your repos stay.',
  'settings.openDashboard': 'Open the dashboard',
  // Phase 2 review fixes (T2.18).
  'errors.sync.slowDown':
    'GitHub asked to slow down several times. Sync waits for the next scheduled run.',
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
  // Phase 3 logic review fixes (2026-11-03).
  'errors.import.futureStamp':
    'The file was not imported: item {number} of the {collection} (id {id}) is dated more than a day in the future. Check the clock of the device that made it. Nothing was changed.',
  'errors.import.futureExport':
    'The file was not imported: it is dated more than a day in the future. Check the clock of the device that made it. Nothing was changed.',
  'errors.import.tooMany':
    'The file was not imported: it has more than {max} {collection}, more than this extension keeps. Nothing was changed.',
  'errors.import.tooManyLinks':
    'The file was not imported: item {number} of the {collection} (id {id}) gives one repository or folder more than {max} links. Nothing was changed.',
  'export.tooLargeForImport':
    'This export is larger than {max} MB, the most an import reads. Keep it as a backup; it cannot be imported back as it is.',
} as const satisfies MessageCatalog;

export type MessageKey = keyof typeof en;

/** The type every catalog satisfies: a missing or extra key is a compile error. */
export type Messages = CatalogShape<typeof en>;
