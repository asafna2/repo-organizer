// The read import of GitHub Lists (T4.18) and the "not in any list" filter.
import type { MessageCatalog } from '../types';

export const githubListsEn = {
  'errors.lists.noAccess':
    'This token cannot read your GitHub Lists, so none were imported. Importing Lists needs a classic token with the user scope.',
  'lists.import.action': 'Import GitHub Lists',
  'lists.import.working': 'Importing GitHub Lists…',
  'lists.import.hint':
    'Reads your GitHub Lists once and makes a top-level folder for each. Nothing is written to GitHub.',
  'lists.import.done':
    'Imported {lists} lists: {created} new folders, {reused} existing folders used again, {added} repositories filed.',
  'filters.notInList': 'Not in any GitHub list',
  'lists.import.none': 'No GitHub Lists were found for this token. Nothing changed.',
} as const satisfies MessageCatalog;
