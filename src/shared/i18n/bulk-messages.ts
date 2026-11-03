// Phase 6 UI (T6.08, T6.10, T6.11, T6.13): the messages of the bulk selection, the bulk bar, the
// preview, the unstar run, the undo status and history, and the auto-tag review. English is the
// source of truth for these keys; en.ts spreads them in, and bulk-messages.he.ts must have the same
// keys (CatalogShape), so the parity of the two catalogs still holds. Wording follows Main.dc.html.
import type { MessageCatalog } from './types';

export const bulkMessages = {
  // Selection (FR-10): a select box on each card and row, "select all shown" and the count.
  'bulk.select.repo': 'Select {name}',
  'bulk.selectAll': 'Select all shown',
  'bulk.selected': {
    one: '1 selected',
    other: '{count} selected',
  },
  'bulk.clear': 'Clear selection',
  'bulk.bar.label': 'Bulk actions',
  'bulk.hint': 'Every action shows a preview first, and you can undo it afterwards.',
  'bulk.keys': 'Space selects the focused repository, Shift+Space a range, Escape clears.',
  // The actions of the bar and their pickers.
  'bulk.action.tag': 'Tag',
  'bulk.action.folder': 'Folder',
  'bulk.action.followUp': 'Follow-up',
  'bulk.action.save': 'Save',
  'bulk.action.unsave': 'Unsave',
  'bulk.action.unstar': 'Unstar',
  'bulk.action.autoTag': 'Suggest tags',
  'bulk.cancel': 'Cancel',
  'bulk.tag.title': {
    one: 'Tags of 1 repository',
    other: 'Tags of {count} repositories',
  },
  'bulk.tag.add': 'Add a tag',
  'bulk.tag.name': 'Tag name',
  'bulk.tag.addPreview': 'Preview adding',
  'bulk.tag.remove': 'Remove a tag',
  'bulk.tag.pick': 'Tag to remove',
  'bulk.tag.removePreview': 'Preview removing',
  'bulk.tag.none': 'The selected repositories have no tags.',
  'bulk.folder.title': {
    one: 'Folder of 1 repository',
    other: 'Folder of {count} repositories',
  },
  'bulk.folder.tree': 'Folders',
  'bulk.folder.add': 'Preview adding to the folder',
  'bulk.folder.remove': 'Preview taking out of the folder',
  'bulk.followUp.title': {
    one: 'Follow-up of 1 repository',
    other: 'Follow-up of {count} repositories',
  },
  'bulk.followUp.clear': 'Preview clearing the follow-up',
  // The preview (no apply without it).
  'bulk.preview.title': 'Preview',
  'bulk.preview.changes': {
    one: '1 repository will change',
    other: '{count} repositories will change',
  },
  'bulk.preview.noOps': {
    one: '1 repository is already as asked and stays as it is',
    other: '{count} repositories are already as asked and stay as they are',
  },
  'bulk.preview.more': {
    one: 'and 1 more',
    other: 'and {count} more',
  },
  'bulk.preview.warnings': 'Before you apply',
  'bulk.preview.apply': {
    one: 'Apply to 1 repository',
    other: 'Apply to {count} repositories',
  },
  'bulk.preview.nothing': 'Nothing to apply: every selected repository is already as asked.',
  'bulk.step.addTag': 'Add the tag {name}',
  'bulk.step.removeTag': 'Remove the tag {name}',
  'bulk.step.addFolder': 'Put in the folder {name}',
  'bulk.step.removeFolder': 'Take out of the folder {name}',
  'bulk.step.setFollowUp': 'Set the follow-up to {when}',
  'bulk.step.clearFollowUp': 'Clear the follow-up',
  'bulk.step.save': 'Save in the extension',
  'bulk.step.unsave': 'Stop saving in the extension',
  'bulk.step.unstar': 'Unstar on GitHub',
  'bulk.noOp.hasTag': { one: '1 already has the tag', other: '{count} already have the tag' },
  'bulk.noOp.lacksTag': { one: '1 does not have the tag', other: '{count} do not have the tag' },
  'bulk.noOp.inFolder': {
    one: '1 is already in the folder',
    other: '{count} are already in the folder',
  },
  'bulk.noOp.notInFolder': {
    one: '1 is not in the folder',
    other: '{count} are not in the folder',
  },
  'bulk.noOp.sameFollowUp': {
    one: '1 already has this follow-up',
    other: '{count} already have this follow-up',
  },
  'bulk.noOp.noFollowUp': { one: '1 has no follow-up', other: '{count} have no follow-up' },
  'bulk.noOp.alreadySaved': { one: '1 is already saved', other: '{count} are already saved' },
  'bulk.noOp.alreadySourced': {
    one: '1 is starred or yours, so it is in the library already',
    other: '{count} are starred or yours, so they are in the library already',
  },
  'bulk.noOp.notSaved': { one: '1 is not saved', other: '{count} are not saved' },
  'bulk.noOp.notStarred': { one: '1 is not starred', other: '{count} are not starred' },
  // What an action did, in the status after it and in the undo history (an entry's label).
  'undo.label.addTag': {
    one: 'Added the tag {name} to 1 repository',
    other: 'Added the tag {name} to {count} repositories',
  },
  'undo.label.removeTag': {
    one: 'Removed the tag {name} from 1 repository',
    other: 'Removed the tag {name} from {count} repositories',
  },
  'undo.label.addFolder': {
    one: 'Put 1 repository in the folder {name}',
    other: 'Put {count} repositories in the folder {name}',
  },
  'undo.label.removeFolder': {
    one: 'Took 1 repository out of the folder {name}',
    other: 'Took {count} repositories out of the folder {name}',
  },
  'undo.label.setFollowUp': {
    one: 'Set a follow-up on 1 repository',
    other: 'Set a follow-up on {count} repositories',
  },
  'undo.label.clearFollowUp': {
    one: 'Cleared the follow-up of 1 repository',
    other: 'Cleared the follow-ups of {count} repositories',
  },
  'undo.label.save': {
    one: 'Saved 1 repository in the extension',
    other: 'Saved {count} repositories in the extension',
  },
  'undo.label.unsave': {
    one: 'Stopped saving 1 repository in the extension',
    other: 'Stopped saving {count} repositories in the extension',
  },
  'undo.label.unstar': {
    one: 'Unstarred 1 repository on GitHub',
    other: 'Unstarred {count} repositories on GitHub',
  },
  'undo.label.autoTag': {
    one: 'Tagged 1 repository from the suggestions',
    other: 'Tagged {count} repositories from the suggestions',
  },
  'undo.label.deleteTag': {
    one: 'Deleted the tag {name}, which 1 repository had',
    other: 'Deleted the tag {name}, which {count} repositories had',
  },
  'undo.label.mergeTag': 'Merged the tag {name} into {target}',
  'bulk.done.nothing': 'Nothing changed: the selected repositories were already as asked.',
  'bulk.undo': 'Undo',
  'bulk.undo.history': 'Undo history',
  'bulk.undone': {
    one: 'Undone: 1 change is back as it was.',
    other: 'Undone: {count} changes are back as they were.',
  },
  'bulk.undone.stale': {
    one: '1 change was edited since and stays as it is.',
    other: '{count} changes were edited since and stay as they are.',
  },
} as const satisfies MessageCatalog;
