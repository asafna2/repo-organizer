// The token and onboarding (T2.19), the permissions table and the privacy statement, and the
// banner shown when GitHub no longer accepts the token.
import type { MessageCatalog } from '../types';

export const authEn = {
  'errors.auth.tokenFormat':
    'This does not look like a GitHub token. Paste the whole token, without spaces.',
  'errors.auth.storage': 'The token could not be saved in this browser. Try again.',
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
  // Try-out 2026-11-08: what the first sync brought in. `count` is the user's own repos.
  'onboarding.sync.result': {
    one: 'Now in your library: {stars} and 1 repo of your own',
    other: 'Now in your library: {stars} and {count} of your own repos',
  },
  'onboarding.sync.stars': {
    one: '1 star',
    other: '{count} stars',
  },
  'token.steps.create': 'Create a fine-grained token on GitHub',
  'token.steps.createLink': 'Open the token creation page',
  'token.steps.access': 'Under {section}, choose {choice}',
  // Try-out 2026-11-08: GitHub's form in its order, its two permission tabs and its labels. The
  // list's name leaves out the word of the token field's label, which E2E finds by a part of it.
  'token.steps.label': 'Steps on GitHub',
  'token.steps.name': 'Name it, for example {name}, and set an expiration of 90 days or less',
  'token.steps.repoTab':
    'In the {tab} tab, choose {button}, add {permission} and set it to {level}. {auto} is added by itself.',
  'token.steps.accountTab':
    'In the {tab} tab, choose {button}, add {permission} and set it to {level}.',
  'token.steps.generate': 'Choose {button} once, then paste the token below',
  'perm.tab': 'Tab',
  'perm.auto': 'Added by itself',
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
} as const satisfies MessageCatalog;
