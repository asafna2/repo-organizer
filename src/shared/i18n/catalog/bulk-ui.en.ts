// The bulk UI (Phase 6, T6.08, T6.10, T6.11, T6.13): the bulk selection, the bulk bar, the
// preview, the unstar run, the undo status and history, and the auto-tag review. The errors and
// plan warnings of the bulk logic are in bulk.en.ts. Wording follows Main.dc.html.
import type { MessageCatalog } from '../types';

export const bulkUiEn = {
  // Selection (FR-10): a select box on each card and row, "select all shown" and the count. The
  // boxes show in selection mode only (NFR-04), which the "Select" toggle starts and ends.
  'bulk.mode': 'Select',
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
  // Review M4: what a screen reader hears of the selection.
  'bulk.selection.cleared': 'Selection cleared',
  'bulk.selected.item': 'Selected',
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
  // D63: none of the selection has a tag of its own, but a fork in it shows its original's tags.
  'bulk.tag.noneOwn':
    'The selected repositories have no tags of their own. The tags on them come from their original.',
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
  // D63: a fork that only shows the tag from its original keeps it after a removal.
  'bulk.noOp.inheritedTag': {
    one: '1 gets the tag from its original',
    other: '{count} get the tag from their original',
  },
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
  // Unstar (T6.13, D49, G2, A9): the confirmation, the run on GitHub and its report.
  'bulk.unstar.needsPermission': 'Unstarring needs a token with the Starring write permission.',
  'bulk.unstar.title': {
    one: 'Unstar 1 repository on GitHub?',
    other: 'Unstar {count} repositories on GitHub?',
  },
  'bulk.unstar.choice': 'After unstarring',
  'bulk.unstar.keep': 'Keep them saved in the extension (recommended)',
  'bulk.unstar.remove': 'Remove them from the library; their tags, notes and links stay',
  // T7.23 (PRD 3.8): the write bucket every GitHub write of the extension shares.
  'bulk.unstar.estimate':
    'Every GitHub write of the extension shares one budget: one a second, 60 a minute and 450 an hour. This takes about {duration}.',
  // Review L1 (PRD 3.8): GitHub takes about 450 star writes an hour.
  'bulk.unstar.hourly':
    'More than 450 in an hour: the run waits for the hourly budget, so keep this page open. If GitHub stops it anyway, the rest can be unstarred later.',
  'bulk.unstar.confirm': {
    one: 'Unstar 1 repository',
    other: 'Unstar {count} repositories',
  },
  'bulk.run.title.unstar': 'Unstarring on GitHub',
  'bulk.run.title.restar': 'Starring again on GitHub',
  'bulk.run.progress': '{done} of {total} done',
  // Code review M6: a run that waits long for the write budget every GitHub write shares.
  'bulk.run.waiting': 'Waiting for the write budget until {time}.',
  'bulk.run.working':
    'At most one repository a second, within the shared write budget. Cancel stops before the next one; what is done stays.',
  'bulk.run.close': 'Close',
  'bulk.report.done': {
    one: 'Unstarred 1 repository.',
    other: 'Unstarred {count} repositories.',
  },
  'bulk.report.restarred': {
    one: 'Starred 1 repository again.',
    other: 'Starred {count} repositories again.',
  },
  // Review M2: what a run changed on GitHub but could not record here, and the way to record it.
  'bulk.report.unrecorded.keep': {
    one: 'Unstarred on GitHub but not recorded in this browser: 1 repository. It is outside Undo, and the next sync takes it out of the library unless it is saved here.',
    other:
      'Unstarred on GitHub but not recorded in this browser: {count} repositories. They are outside Undo, and the next sync takes them out of the library unless they are saved here.',
  },
  'bulk.report.unrecorded.remove': {
    one: 'Unstarred on GitHub but not recorded in this browser: 1 repository. It is outside Undo until it is recorded here.',
    other:
      'Unstarred on GitHub but not recorded in this browser: {count} repositories. They are outside Undo until they are recorded here.',
  },
  'bulk.report.unrecorded.restar': {
    one: 'Starred again on GitHub but not recorded in this browser: 1 repository. It stays in the undo entry until it is recorded here.',
    other:
      'Starred again on GitHub but not recorded in this browser: {count} repositories. They stay in the undo entry until they are recorded here.',
  },
  'bulk.report.record.keep': 'Save these in the extension',
  'bulk.report.record': 'Record these here',
  'bulk.report.notStarred': {
    one: '1 was no longer starred and was left as it is.',
    other: '{count} were no longer starred and were left as they are.',
  },
  'bulk.report.stale': {
    one: '1 changed since the unstar and was left as it is.',
    other: '{count} changed since the unstar and were left as they are.',
  },
  'bulk.report.failed': {
    one: '1 could not be changed:',
    other: '{count} could not be changed:',
  },
  'bulk.report.failure': '{name}: {reason}',
  'bulk.report.notAttempted': {
    one: '1 was not tried.',
    other: '{count} were not tried.',
  },
  'bulk.report.cancelled': 'Cancelled. What was done before that stays done.',
  'bulk.report.stopped': 'Stopped: {reason}',
  // The status after a run that did not go through as asked (Phase 6 UI review M1).
  'bulk.ran.unstarred': {
    one: 'Unstarred 1 of {total} repositories on GitHub.',
    other: 'Unstarred {count} of {total} repositories on GitHub.',
  },
  'bulk.ran.noneUnstarred': 'No repository was unstarred on GitHub.',
  'bulk.ran.unrecorded': {
    one: '1 of them is not recorded in this browser and is outside Undo.',
    other: '{count} of them are not recorded in this browser and are outside Undo.',
  },
  'bulk.ran.restarred': {
    one: 'Starred 1 of {total} repositories again.',
    other: 'Starred {count} of {total} repositories again.',
  },
  'bulk.ran.noneRestarred': 'No repository was starred again.',
  'bulk.ran.restarUnrecorded': {
    one: '1 of them is starred on GitHub but not yet recorded here: Undo records it.',
    other: '{count} of them are starred on GitHub but not yet recorded here: Undo records them.',
  },
  'bulk.ran.failed': {
    one: '1 could not be changed.',
    other: '{count} could not be changed.',
  },
  // The undo history (`#/history`, D21): the entries of the undo log.
  'history.title': 'Undo history',
  'history.body':
    'The last 20 actions of the past 7 days. Undo puts back what an action changed, except what was edited since.',
  'history.list': 'Actions that can be undone',
  'history.empty': 'Nothing to undo.',
  'history.undoable': {
    one: '1 change can be undone.',
    other: '{count} changes can be undone.',
  },
  'history.github': 'Undo stars them again on GitHub, within the shared write budget.',
  'history.none': 'Everything it changed was edited since, so nothing is left to undo.',
  'history.back': 'Back to the library',
  'history.tags': 'Deleting or merging a tag can be undone in the undo history.',
  // The auto-tag review (T6.10, FR-11, D20): nothing is tagged without approval.
  'autoTag.title': 'Suggested tags',
  'autoTag.body':
    'From the topics and languages of the selected repositories: each on at least {min} of them, at most {max} suggestions. Nothing is tagged until you accept a suggestion and apply it.',
  'autoTag.empty':
    'No suggestions: no topic or language is on at least {min} of the selected repositories.',
  'autoTag.list': 'Suggestions',
  'autoTag.adds': {
    one: 'Adds the tag to 1 repository',
    other: 'Adds the tag to {count} repositories',
  },
  'autoTag.kind.topic': 'topic',
  'autoTag.kind.language': 'language',
  'autoTag.name': 'Tag name for {term}',
  'autoTag.map': 'Tag for {term}',
  'autoTag.map.new': 'A new tag',
  'autoTag.merge': 'Merge {term} into',
  'autoTag.merge.none': 'Keep separate',
  'autoTag.merged': 'Merged into {name}',
  'autoTag.accept': 'Accept',
  'autoTag.reject': 'Reject',
  'autoTag.preview': {
    one: 'Preview 1 accepted tag',
    other: 'Preview {count} accepted tags',
  },
} as const satisfies MessageCatalog;
