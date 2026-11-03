// The owners section (FR-20, T4.20) and the owner-page import (FR-19, T7.23).
import type { MessageCatalog } from '../types';

export const ownersEn = {
  'owners.title': 'Owners',
  'owners.auto': 'automatic, by owner',
  'owners.more': {
    one: '1 more owner',
    other: '{count} more owners',
  },
  'owners.less': 'Show fewer',
  'owners.kicker': 'Owner',
  'owners.sub':
    'An automatic group: everything you have from this owner, starred, your own or saved in the extension.',
  'owners.link': '{login} on GitHub',
  // Phase 7 (FR-19, T7.23): the errors of the owner-page import, its star writes and its undo.
  'errors.ownerImport.notOwnerPage': 'Open the page of this user or organization to add from it.',
  'errors.ownerImport.notFound': 'GitHub has no user or organization of that name.',
  'errors.ownerImport.notListed':
    'Some of the chosen repositories are not public repositories of this owner. Nothing was changed.',
  'errors.ownerImport.batchNotFound': 'This import no longer exists.',
  'errors.ownerImport.pending': 'Undo is possible once every star of this import is written.',
  'errors.ownerImport.undone': 'This import was already undone.',
  'errors.ownerImport.otherDevice': 'This import was made on another device; undo it there.',
  'errors.ownerImport.noStarPermission':
    'This token cannot star repositories, so the ones not starred yet were left out. Starring needs the Starring permission with read and write access.',
  'errors.ownerImport.undoIncomplete':
    'Some stars of this import could not be removed. Undo again to try the rest.',
} as const satisfies MessageCatalog;
