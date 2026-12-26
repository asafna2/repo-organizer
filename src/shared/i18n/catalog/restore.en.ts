// D62: the guided restore after the extension's data on this computer was deleted (the token step,
// the backup found in the secret gist, and what came back), from Main.dc.html, A2-Backup.dc.html
// and A3-Done.dc.html of the restore canvas; the page that renews the token, and the library's
// alerts when the backup is at risk (Alerts.dc.html). GitHub's own words (a button, a tab, a
// permission) come in as {placeholders}, in English as GitHub shows them.
import type { MessageCatalog } from '../types';

export const restoreEn = {
  'restore.steps': 'Restore steps',
  'restore.step.token': 'Token',
  'restore.step.backup': 'Backup',
  'restore.step.done': 'Done',
  'restore.lost.kicker': "This computer's extension data was deleted",
  'restore.token.titleKnown': 'Your backup is safe, and everything can come back',
  'restore.token.introKnown':
    'Your tags, notes, folders and links are kept in the secret gist of your GitHub account. Three steps, and Repo Organizer is back as it was.',
  'restore.token.title': 'Repo Organizer can get back to work',
  'restore.token.intro':
    'If the backup on GitHub was on, your tags, notes, folders and links come back from it. Start by renewing the token.',
  'restore.token.continue': 'Continue to the backup',
  'restore.card.title': 'Step 1: renew the token',
  'restore.card.intro':
    'The old token still exists on GitHub, but the extension can no longer read it. Renew it, and its permissions stay as they were.',
  'restore.card.open': 'Open the token page on GitHub',
  'restore.card.openLink': 'Open the token page',
  'restore.card.pick': 'Click the token whose name starts with {name}',
  'restore.card.regenerate': 'Click {button}, choose an expiration, and click {button} again',
  'restore.card.paste': 'Copy the new token and paste it here',
  'restore.card.warning':
    'Do not take a picture of the token page, and do not send the token to anyone, not even in a chat.',
  'restore.card.create':
    'No such token in the list? {link}, with the permissions the extension needs.',
  'restore.card.createLink': 'Create a new token',
  'restore.offer.searching': 'Looking for a backup…',
  'restore.backup.searching': 'Looking for the backup on GitHub…',
  'restore.backup.title': 'We found your backup',
  'restore.backup.intro':
    'This is what it holds. All of it comes back to the library in one click.',
  'restore.backup.label': 'What the backup holds',
  'restore.backup.secret': 'Secret Gist',
  'restore.backup.savedAt': 'Last saved: {date}',
  'restore.backup.versions': {
    one: 'GitHub also keeps one earlier version of the backup.',
    other: 'GitHub also keeps {count} earlier versions of the backup.',
  },
  'restore.backup.versionsUnknown': 'GitHub also keeps the earlier versions of the backup.',
  'restore.backup.openGist': 'Open the gist on GitHub',
  'restore.backup.whatTitle': 'What happens when you click',
  'restore.backup.what.library':
    'What is in the backup comes into the library. Nothing is deleted, not here and not on GitHub.',
  'restore.backup.what.on':
    'The backup turns on again, and every change you make is saved to it by itself.',
  'restore.backup.restore': 'Restore everything',
  'restore.backup.restoring': 'Restoring…',
  'restore.backup.skip': 'Continue without restoring',
  'restore.backup.skipHint':
    'Without restoring, the backup stays on GitHub as it is. You can restore it later in the settings, in the {section} section.',
  'restore.backup.retry': 'Check again',
  'restore.backup.failedTitle': 'The backup could not be checked',
  'restore.backup.notEmptyTitle': 'This computer already has data',
  'restore.backup.notEmpty':
    'It already has tags, notes or links, so the restore does not run from here. You can turn the backup on in the settings, in the {section} section.',
  'restore.backup.openSettings': 'Open the settings',
  'restore.none.title': 'We found no backup',
  'restore.none.body':
    "GitHub has no Repo Organizer backup in this token's account. If the backup was on, the token may lack the Gists permission.",
  'restore.permission.title': 'The token cannot read the backup',
  'restore.permission.body': 'It lacks the {permission} permission. Add it on the token page:',
  'restore.permission.edit': 'Click the token, then {button}',
  'restore.permission.add': 'On the {tab} tab, click {button} and choose {permission}',
  'restore.permission.level': 'Choose {level} and click {button}',
  'restore.stat.tags': { one: 'tag', other: 'tags' },
  'restore.stat.notes': { one: 'note', other: 'notes' },
  'restore.stat.links': { one: 'link', other: 'links' },
  'restore.stat.savedRepos': { one: 'saved repository', other: 'saved repositories' },
  'restore.stat.folders': { one: 'folder', other: 'folders' },
  'restore.count.tags': { one: '{count} tag', other: '{count} tags' },
  'restore.count.notes': { one: '{count} note', other: '{count} notes' },
  'restore.count.links': { one: '{count} link', other: '{count} links' },
  'restore.count.savedRepos': {
    one: '{count} saved repository',
    other: '{count} saved repositories',
  },
  'restore.count.folders': { one: '{count} folder', other: '{count} folders' },
  'restore.done.title': 'Everything is back',
  'restore.done.intro': 'The library is ready, and the backup works again.',
  'restore.done.label': 'What came back',
  'restore.done.reading': 'Your stars and repositories are being read from GitHub now.',
  'restore.done.read': 'Your stars and repositories were read again from GitHub.',
  'restore.done.restored': 'Back from the backup: {list}.',
  'restore.done.backupOn':
    'The backup is on: saved now, and from now on saved by itself after every change.',
  'restore.done.expiry':
    'The new token expires on {date}. A week before, the library shows a reminder to renew it, so the backup does not stop.',
  'restore.renew.title': 'Renew the token',
  'restore.renew.intro': 'Renew the token on GitHub, and its permissions stay as they were.',
  'restore.renew.save': 'Save the token',
  'restore.alert.expiring': {
    one: 'The token expires tomorrow',
    other: 'The token expires in {count} days',
  },
  'restore.alert.expiresToday': 'The token expires today',
  'restore.alert.expiringBody':
    'After that, the library and the backup stop updating. Renewing takes a minute.',
  'restore.alert.renew': 'Renew the token',
  'restore.alert.stopped': 'The backup stopped',
  'restore.alert.stoppedSince':
    'GitHub no longer accepts the token. What you changed since {time} is kept only on this computer.',
  'restore.alert.stoppedBody':
    'GitHub no longer accepts the token, and new changes are kept only on this computer.',
  'restore.alert.off': 'The backup is off',
  'restore.alert.offBody':
    'If the data on this computer is deleted, there is nothing to bring it back from.',
  'restore.alert.turnOn': 'Turn the backup on',
  'restore.alert.waiting': 'Your backup is waiting on GitHub',
  'restore.alert.waitingBody':
    'Your tags, notes and links are not on this computer, but they are kept in your secret gist.',
  'restore.alert.restore': 'Restore from the backup',
  'restore.alert.waitingBodyMerge':
    'Your tags, notes and links are kept in your secret gist. To bring them back here, turn the backup on in the settings.',
} as const satisfies MessageCatalog;
