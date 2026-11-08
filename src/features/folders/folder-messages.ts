// The text of a folder error (T4.07, T4.16, T4.17): its message with what it names, the sibling
// that already has the name or the limit that was passed.
import type { Translate } from '@/shared/i18n/translate';
import type { FolderItemError } from './folder-item-store';
import { FOLDER_NAME_MAX } from './folder-name';
import type { FolderError } from './folder-store';

export function folderErrorText(error: FolderError | FolderItemError, t: Translate): string {
  if (error.code === 'duplicate-name') {
    return t(error.messageKey, { name: error.existing.name });
  }
  return t(error.messageKey, { max: 'max' in error ? error.max : FOLDER_NAME_MAX });
}
