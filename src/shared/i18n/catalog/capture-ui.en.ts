// Phase 7, UI half B: the tab capture of the popup and of the dashboard route `#/capture` (T7.17,
// T7.18, FR-17), the owner import route `#/owner-import/<login>` (T7.22, FR-19), the repository
// route `#/repo/<owner>/<name>` where the injected UI sends deletions, and restoring the note from
// before edits on github.com (security review M3). Wording follows Capture.dc.html and
// OrgImport.dc.html.
import type { MessageCatalog } from '../types';

export const captureUiEn = {
  'capture.dialog': 'Save this tab as a link',
  'capture.openDashboard': 'Open dashboard',
  'capture.loading': 'Reading the tab…',
  // Try-out 2026-11-08: the browser hides the URL of this tab (chrome:// pages), not an error.
  'capture.unsavable': "This page can't be saved",
  'capture.current': 'Current tab',
  'capture.source.pending': 'From the context menu',
  'capture.source.tab': 'The active tab',
  'capture.url': 'Address to save',
  'capture.stripped':
    'Parts that looked like a password or a token were taken out of this address.',
  'capture.linkTitle': 'Link name',
  'capture.saveTo': 'Save to',
  'capture.search': 'Search repos',
  'capture.repos': 'Repos',
  'capture.reposRecent': 'Starred or saved most recently',
  'capture.reposPicked': 'Picked repos',
  'capture.folders': 'Folders',
  'capture.noMatch': 'No repo by that name.',
  'capture.emptyLibrary': 'Your library is empty. Open the dashboard and connect GitHub first.',
  'capture.picked': {
    one: 'One destination picked',
    other: '{count} destinations picked',
  },
  'capture.pickedNone': 'No destination picked yet',
  'capture.save': 'Save link',
  'capture.saving': 'Saving…',
  'capture.savedTitle': 'Link saved',
  'capture.savedTo': 'Saved to: {targets}',
  'capture.failedTo': 'Not saved to {targets}: {reason}',
  'capture.undo': 'Undo',
  'capture.undone': 'The link was taken out again.',
  'capture.openInDashboard': 'Open in dashboard',
  'capture.closing': 'Link saved. This tab closes now.',
  'capture.goingBack': 'Link saved. Going back to the dashboard.',
  'capture.nothing':
    'Nothing waits to be saved. Right-click a page or a link and choose "Save as a link to a repository…", or click the extension icon on the tab to save.',
  'errors.capture.readFailed': 'The library could not be read. Close this and try again.',
  // Try-out 2026-11-12 (D58): the popup on a repository page saves that repository in one click.
  'popup.repo.title': 'This repo',
  // Code review L3: a link right-clicked for the context menu, not the page itself.
  'popup.repo.titleLinked': 'The linked repo',
  // The user's feedback (2026-11-12): "In your library" alone was not clear; the state says it all.
  'popup.repo.notInLibrary': 'This repo is not in your library yet',
  'popup.repo.notInLibraryLinked': 'The linked repo is not in your library yet',
  'popup.repo.inLibrary': 'This repo is already in your library',
  'popup.repo.inLibraryLinked': 'The linked repo is already in your library',
  // The quiet line below it: the folders and the tags of the repo.
  'popup.repo.summaryFolders': { one: 'Folder:', other: 'Folders:' },
  'popup.repo.summaryTags': { one: 'Tag:', other: 'Tags:' },
  'popup.repo.save': 'Save to library',
  'popup.repo.saving': 'Saving…',
  'popup.repo.opening': 'Saved. Opening it in the dashboard…',
  'popup.repo.edit': 'Edit',
  // The user's feedback (2026-11-12): the note and the links of the repo, read-only in the popup.
  'popup.repo.notesLinks': 'Notes and links',
  'popup.repo.noNote': 'No note yet',
  'popup.repo.noLinks': 'No links yet',
  // Code review P-L5: the links part while they are read.
  'popup.repo.readingLinks': 'Reading the links…',
  'popup.repo.tokenSettings': 'Open the token settings',
  'popup.repo.linkToggle': 'Save this page as a link to another repo',
  // T7.22 (FR-19): the owner import in the dashboard.
  'ownerImport.kicker': 'Import from GitHub',
  'ownerImport.title': 'Add repos from {login}',
  'ownerImport.lede':
    'Pick what matters, and decide repo by repo: star it on GitHub, or save it only in the extension.',
  'ownerImport.invalid': 'This is not the name of a GitHub user or organization.',
  'ownerImport.loading': 'Loading the repositories of {login}…',
  'ownerImport.count.Organization': {
    one: 'One repository in this organization',
    other: '{count} repositories in this organization',
  },
  'ownerImport.count.User': {
    one: 'One repository of this user',
    other: '{count} repositories of this user',
  },
  'ownerImport.hidden': {
    one: 'Hidden: one fork or archived repository',
    other: 'Hidden: {count} forks and archived repositories',
  },
  // UI security review L-4 and code review L5: one page when the route opens, more on a click.
  'ownerImport.countSoFar': 'Listed so far: {count}',
  'ownerImport.inLibrary': 'Already in your library: {count} of {total}',
  'ownerImport.loadMore': 'Load more repositories',
  'ownerImport.loadingMore': 'Loading more repositories…',
  'ownerImport.capped': 'The list stops at 500 repositories, the most one import takes.',
  'ownerImport.hiddenShown': 'Forks and archived repositories are shown',
  'ownerImport.showHidden': 'Show forks and archived',
  'ownerImport.skipped': {
    one: 'One repository GitHub sent could not be read and is left out.',
    other: '{count} repositories GitHub sent could not be read and are left out.',
  },
  'ownerImport.forAll': 'For all rows:',
  'ownerImport.modeGroup': 'How to add the chosen repos',
  'ownerImport.mode.save': 'Save in extension',
  'ownerImport.mode.star': 'Star on GitHub',
  'ownerImport.noStarWrite':
    'This token cannot star repositories, so every repo is saved in the extension only.',
  'ownerImport.permissions': 'Change the token',
  'ownerImport.folder': 'Put them in a new folder named {login}',
  // The user's question (2026-11-12): a top-level folder of that name is reused, never doubled.
  'ownerImport.folderExisting': 'Put them in your existing folder {login}',
  'ownerImport.list': 'Repositories of {login}',
  'ownerImport.fork': 'fork',
  'ownerImport.archived': 'archived',
  'ownerImport.state.starred': 'Already starred',
  'ownerImport.state.saved': 'Already saved',
  'ownerImport.row.star': 'Star',
  'ownerImport.row.save': 'In extension',
  'ownerImport.row.toggleName': '{choice} for {name}',
  'ownerImport.row.toggle':
    '{name}: switch between a star on GitHub and saving only in the extension',
  'ownerImport.chosen': {
    one: 'One repo chosen: {stars} to star, {saves} to save',
    other: '{count} repos chosen: {stars} to star, {saves} to save',
  },
  'ownerImport.noneChosen': 'No repositories chosen.',
  'ownerImport.preview': 'Preview',
  'ownerImport.previewTitle': 'Before anything is written',
  'ownerImport.preview.star': {
    one: 'One repo will be starred on GitHub.',
    other: '{count} repos will be starred on GitHub.',
  },
  'ownerImport.preview.save': {
    one: 'One repo will be saved only in the extension.',
    other: '{count} repos will be saved only in the extension.',
  },
  'ownerImport.preview.skipped': {
    one: 'One is already in your library and stays as it is.',
    other: '{count} are already in your library and stay as they are.',
  },
  'ownerImport.preview.downgraded': {
    one: 'One is saved instead of starred: this token cannot star.',
    other: '{count} are saved instead of starred: this token cannot star.',
  },
  'ownerImport.preview.folder': 'A new folder is created: {name}.',
  'ownerImport.preview.reuseFolder': 'They are added to your existing folder: {name}.',
  'ownerImport.preview.noFolder': 'No folder is created.',
  'ownerImport.preview.estimate': 'The last star should be written {time}.',
  'ownerImport.confirm': {
    one: 'Import one repo',
    other: 'Import {count} repos',
  },
  'ownerImport.back': 'Change the choice',
  'ownerImport.statusTitle': 'The import from {login}',
  'ownerImport.state.running': 'Writing the stars…',
  'ownerImport.state.waiting': 'Waiting for the write budget. The next star can be written {time}.',
  'ownerImport.state.done': 'The import is done.',
  'ownerImport.state.undoing': 'Undoing the import…',
  'ownerImport.state.undone': 'This import was undone.',
  'ownerImport.counts':
    'Starred: {starDone}. Saved: {saveDone}. Waiting: {starPending}. Failed: {starFailed}.',
  'ownerImport.estimate': 'The last write should start {time}.',
  // Data loss found in the user's testing (2026-11-08): the undo asks first and says what goes.
  'ownerImport.undoAsk': 'Undo this import…',
  'ownerImport.undoConfirm.title': 'Undo the import from {login}?',
  'ownerImport.undoConfirm.saves': {
    one: 'One repo you saved from {login} will be removed.',
    other: '{count} repos you saved from {login} will be removed.',
  },
  'ownerImport.undoConfirm.stars': {
    one: 'The star it added to one repo will be removed on GitHub.',
    other: 'The stars it added to {count} repos will be removed on GitHub.',
  },
  'ownerImport.undoConfirm.folder':
    'The folder {login} will be removed too, unless it has a note or you changed it after the import.',
  'ownerImport.undo': 'Yes, undo the import',
  'ownerImport.undoKeep': 'Keep the import',
  'ownerImport.earlierTitle': 'The earlier import from {login}',
  'ownerImport.earlierWhen': 'Made {time}',
  'ownerImport.again': 'Import more from {login}',
  // The repository route (security review M3: the injected UI sends deletions here).
  'repoRoute.loading': 'Looking for {name} in your library…',
  'repoRoute.missing': '{name} is not in your library.',
  'repoRoute.missingBody': 'Save it in the extension to give it tags, a note and links.',
  'repoRoute.save': 'Save in extension',
  'repoRoute.saving': 'Saving…',
  // Security review M3: the note from before edits on github.com.
  'noteRestore.title': 'Before the edits on github.com',
  'noteRestore.titleRestored': 'Before the restore',
  'noteRestore.kept': 'Kept {time}',
  'noteRestore.restore': 'Restore this version',
  'noteRestore.restored': 'Restored. The text it replaced is kept here, so this can be undone.',
} as const satisfies MessageCatalog;
