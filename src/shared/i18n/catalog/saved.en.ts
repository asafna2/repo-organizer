// Repositories saved in the extension (FR-19): the errors of the store and of GitHub, the saved
// view and saving a repository by its name.
import type { MessageCatalog } from '../types';

export const savedEn = {
  'errors.saved.alreadySourced':
    'This repository is already starred or yours, so there is no need to save it.',
  'nav.saved': 'Saved in extension',
  'head.saved.title': 'Saved in the extension',
  'head.saved.body': 'Repos you saved without starring them on GitHub. Nobody else can see them.',
  'card.saved': 'Saved in the extension',
  'saved.notice': 'Saved only in the extension. It is not starred on GitHub.',
  'saved.star': 'Star on GitHub',
  'saved.starring': 'Starring on GitHub…',
  'saved.starredNow': 'Starred on GitHub.',
  'saved.noStarWrite':
    'Starring needs a token with the optional permission Starring: Read and write.',
  'saved.permissions': 'Change the token',
  'saved.goneNotice':
    'This repo is no longer in your stars or your repos. Save it to keep it in the library.',
  'saved.save': 'Save in the extension',
  'saved.savingNow': 'Looking it up on GitHub…',
  'saved.savedNow': 'Saved in the extension.',
  'saved.add.title': 'Save a repository',
  'saved.add.label': 'owner/name or a GitHub link',
  'saved.add.placeholder': 'owner/name',
  'saved.add.submit': 'Save',
  'saved.add.done': '{name} was saved in the extension.',
  'saved.add.exists': '{name} is already in your library.',
  'saved.add.show': 'Show it',
  'errors.saved.notRepoName': 'Type owner/name, or the link of a repository on github.com.',
  'errors.saved.notFound':
    'GitHub has no repository {name} that this token can see. Nothing was saved.',
  'errors.saved.noToken': 'Connect a GitHub token first.',
  'errors.saved.starFailed':
    'GitHub did not star the repository (status {status}). It stays saved in the extension.',
  'errors.saved.rateLimit': 'GitHub’s request limit was reached. Try again after {time}.',
  'errors.saved.secondaryRateLimit': 'GitHub asked to slow down. Try again in a few minutes.',
  'errors.saved.network': 'GitHub could not be reached. Check the connection and try again.',
  'errors.saved.github': 'GitHub answered with an error. Nothing was changed. Try again later.',
  'saved.add.notListed':
    'Its details are not in the library yet. It shows after the next sync of your repositories.',
  // T7.23: the shared write bucket has no slot for a while (a pause, or the hourly cap).
  'errors.saved.writesBusy':
    'The extension’s writes to GitHub are paused or at their limit right now. Try again after {time}.',
  // Try-out 2026-11-12, code review M3 (D58): the popup's quick saves, a few a minute.
  'errors.saved.tooFast': 'Too many saves in a short time. Try again in a minute.',
} as const satisfies MessageCatalog;
