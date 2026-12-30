// D66: the file of one tag – "Export" in the head of a tag's view, and "Import a tag" on the shelf
// of tags and in the settings.
import type { MessageCatalog } from '../types';

export const tagShareEn = {
  'tagShare.count.repos': { one: '1 repository', other: '{count} repositories' },
  'tagShare.count.notes': { one: '1 note', other: '{count} notes' },
  'tagShare.count.links': { one: '1 link', other: '{count} links' },
  'tagShare.count.fresh': { one: '1 new', other: '{count} new' },
  'tagShare.count.of': '({count})',
  'tagShare.more': { one: 'and 1 more', other: 'and {count} more' },
  'tagShare.export.button': 'Export',
  'tagShare.export.form': 'Export {name}',
  'tagShare.export.title': 'Export {name} to a file',
  'tagShare.export.checking': 'Checking on GitHub which repositories are public…',
  'tagShare.export.gets': {
    one: 'The file gets 1 repository:',
    other: 'The file gets {count} repositories:',
  },
  'tagShare.export.whoGets':
    'Whoever gets the file can import it into Repo Organizer, and sees everything in it.',
  'tagShare.export.what': 'What goes in the file',
  'tagShare.export.notes': 'Notes',
  'tagShare.export.links': 'Links',
  'tagShare.export.privateOut': {
    one: '1 private repository stays out of the file',
    other: '{count} private repositories stay out of the file',
  },
  'tagShare.export.privateOne':
    '{name} is private. Only a public repository can go in the file: its owner can make it public in its Settings on GitHub, at the bottom of the page, under Change visibility.',
  'tagShare.export.privateMany':
    'Only a public repository can go in the file: its owner can make it public in its Settings on GitHub, at the bottom of the page, under Change visibility.',
  'tagShare.export.openSettings': 'Open its settings on GitHub',
  'tagShare.export.openSettingsOf': 'Open the settings of {name} on GitHub',
  'tagShare.export.checkAgain': 'Check again',
  'tagShare.export.privateData': {
    one: 'Its note and links stay out too.',
    other: 'Their notes and links stay out too.',
  },
  'tagShare.export.heldLinks': {
    one: '1 link leads to a private repository, or to one GitHub did not confirm as public, or names one, so it stays out too.',
    other:
      '{count} links lead to a private repository, or to one GitHub did not confirm as public, or name one, so they stay out too.',
  },
  'tagShare.export.heldNotes': {
    one: '1 note names a private repository, or one GitHub did not confirm as public, so it stays out too.',
    other:
      '{count} notes name a private repository, or one GitHub did not confirm as public, so they stay out too.',
  },
  'tagShare.export.review': 'Read the notes and links that go in',
  'tagShare.export.changed':
    'GitHub’s answer changed since the list was shown, so no file was made. Check the list again, then download.',
  'tagShare.export.tagNameHeld':
    'The name of the tag names a private repository, or one GitHub did not confirm as public, so no file can be made. Rename the tag first.',
  'tagShare.export.missing': {
    one: 'GitHub did not find 1 repository, so it stays out: {names}.',
    other: 'GitHub did not find {count} repositories, so they stay out: {names}.',
  },
  'tagShare.export.none':
    'No repository of this tag can go in a file: each is private, or GitHub did not find it.',
  'tagShare.export.failed': 'Could not check the repositories on GitHub, so no file was made.',
  'tagShare.export.tooLarge':
    'The file would be too large to import: over {max} MB, or over {repos} repositories. Uncheck Notes or Links, or split the tag.',
  'tagShare.export.download': 'Download the file',
  'tagShare.export.cancel': 'Cancel',
  'tagShare.export.tryAgain': 'Try again',
  'tagShare.export.saved': 'Saved to your downloads: {file}',
  'tagShare.export.savedWhat': '{repos}, {notes}, {links}.',
  'tagShare.export.savedPrivate': {
    one: 'The private repository stayed out.',
    other: 'The {count} private repositories stayed out.',
  },
  'tagShare.export.savedMissing': {
    one: '1 repository GitHub did not find stayed out.',
    other: '{count} repositories GitHub did not find stayed out.',
  },
  'tagShare.import.button': 'Import a tag',
  'tagShare.import.choose': 'Choose a tag file',
  'tagShare.import.settingsHint':
    'Got the file of a tag from someone? Import it: its repositories, notes and links join your library.',
  'tagShare.import.reading': 'Reading the file and checking its repositories on GitHub…',
  'tagShare.import.importing': 'Importing…',
  'tagShare.import.title': 'Import the tag {name}',
  'tagShare.import.from': 'From the file {file}, made on {date}: {repos}, {notes}, {links}.',
  'tagShare.import.list': 'What happens to each repository',
  'tagShare.import.new': 'New',
  'tagShare.import.inLibrary': 'In your library',
  'tagShare.import.row.saved': 'Saved in the extension',
  'tagShare.import.row.savedNote': 'Saved in the extension, with its note',
  'tagShare.import.row.savedLinks': 'Saved in the extension, with {links}',
  'tagShare.import.row.savedNoteLinks': 'Saved in the extension, with its note and {links}',
  'tagShare.import.row.tag': 'Gets the tag',
  'tagShare.import.row.tagNote': 'Gets the tag and its note',
  'tagShare.import.row.tagLinks': 'Gets the tag and {links}',
  'tagShare.import.row.tagNoteLinks': 'Gets the tag, its note and {links}',
  'tagShare.import.row.under':
    'You have a note on it: yours stays, and the note from the file goes under it.',
  'tagShare.import.row.tooLong':
    'The note from the file does not fit under yours, so it stays out.',
  'tagShare.import.missing': {
    one: 'GitHub did not find 1 repository of the file, so it stays out: {names}.',
    other: 'GitHub did not find {count} repositories of the file, so they stay out: {names}.',
  },
  'tagShare.import.none':
    'GitHub did not find any repository of this file, so there is nothing to import.',
  'tagShare.import.name': 'Name of the tag',
  'tagShare.import.nameHint': 'If you already have a tag with this name, the repositories join it.',
  'tagShare.import.nameJoins': 'You already have the tag {name}: the repositories join it.',
  'tagShare.import.go': 'Import',
  'tagShare.import.cancel': 'Cancel',
  'tagShare.import.error.too-large': 'This file is too large to be a tag file (over {max} MB).',
  'tagShare.import.error.not-json': 'This file is not a tag file: it could not be read as one.',
  'tagShare.import.error.not-tag-file':
    'This file is not a tag file. A tag file comes from Export in the head of a tag.',
  'tagShare.import.error.full-export':
    'This is the file of a full export. Import it in Settings, under Export and import.',
  'tagShare.import.error.newer':
    'This tag file comes from a newer version of Repo Organizer. Update the extension, then import it.',
  'tagShare.import.error.invalid':
    'This tag file is damaged or was changed by hand, so it cannot be imported.',
  'tagShare.import.error.unreadable': 'The browser could not read this file. Try again.',
  'tagShare.import.failed': 'Could not check the repositories of the file on GitHub.',
  'tagShare.import.done': 'Imported {name}: {repos}, {notes}, {links}.',
  'tagShare.import.doneFresh': 'Imported {name}: {repos} ({fresh}), {notes}, {links}.',
  'tagShare.import.undo': 'Undo',
  'tagShare.import.undone': 'The import was undone.',
  'tagShare.import.undoneKept': {
    one: 'A note you changed after the import stays as it is.',
    other: '{count} notes you changed after the import stay as they are.',
  },
  'tagShare.import.undoneTagKept': 'The tag stays, since other repositories have it now.',
  'tagShare.import.undoFailed': {
    one: 'The import was undone, except 1 change that could not be taken back.',
    other: 'The import was undone, except {count} changes that could not be taken back.',
  },
} as const satisfies MessageCatalog;
