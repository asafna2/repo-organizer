// The reason a rename gave, for the tag manager's rows and the head of a tag's view (round 29): an
// error to say, or an offer to merge into the live tag that has the name; and the undo label of
// that merge.
import type { Tag } from '@/shared/db/types';
import type { UndoLabel } from '@/shared/db/undo-types';
import type { MessageKey } from '@/shared/i18n/en';
import type { TranslateParams } from '@/shared/i18n/translate';
import type { TagError } from './tag-store';

export type RenameProblem =
  | {
      readonly kind: 'error';
      readonly key: MessageKey;
      /** The message's slots, when it names a tag. */
      readonly params?: TranslateParams;
    }
  | { readonly kind: 'merge'; readonly source: Tag; readonly target: Tag }
  | null;

export function problemOf(error: TagError): RenameProblem {
  return error.code === 'merge-suggested'
    ? { kind: 'merge', source: error.source, target: error.target }
    : { kind: 'error', key: error.messageKey };
}

export function mergeLabel(source: Tag, target: Tag): UndoLabel {
  return { action: 'mergeTag', count: 0, name: source.name, target: target.name };
}
