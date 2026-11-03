// T6.10: the state of the auto-tag review; stub until the implementation.
import type { AutoTagAssignment } from '@/features/bulk/bulk-types';
import type { TagSuggestion } from './suggest-tags';
import type { TermKind } from './topic-frequency';

export type Decision = 'pending' | 'accepted' | 'rejected';

export interface ReviewItem {
  /** The suggestion's tag key: it names the item for the whole review. */
  readonly key: string;
  /** The term as it was suggested, for the accessible names of the item's controls. */
  readonly term: string;
  /** The name of the tag to create (edited by the user). */
  readonly name: string;
  /** The live tag it goes to; null: a new tag named `name`. */
  readonly existingTagId: string | null;
  readonly kinds: readonly TermKind[];
  readonly repoIds: readonly number[];
  readonly decision: Decision;
  /** The key of the item it was merged into; null while it stands on its own. */
  readonly mergedInto: string | null;
}

export type ReviewAction =
  | { readonly kind: 'rename'; readonly key: string; readonly name: string }
  | { readonly kind: 'map'; readonly key: string; readonly tagId: string | null }
  | { readonly kind: 'decide'; readonly key: string; readonly decision: Decision }
  | { readonly kind: 'merge'; readonly key: string; readonly into: string | null };

export function reviewItemsOf(suggestions: readonly TagSuggestion[]): readonly ReviewItem[] {
  throw new Error(`not implemented: ${String(suggestions.length)}`);
}

export function reviewReducer(
  items: readonly ReviewItem[],
  action: ReviewAction,
): readonly ReviewItem[] {
  throw new Error(`not implemented: ${String(items.length)} ${action.kind}`);
}

export function acceptedAssignments(items: readonly ReviewItem[]): readonly AutoTagAssignment[] {
  throw new Error(`not implemented: ${String(items.length)}`);
}
