// T6.10 (FR-11, D20): the state of the auto-tag review, over the suggestions of one round
// (suggest-tags.ts). Every suggestion starts undecided; only the accepted ones become assignments
// for the bulk plan (`planBulk({ kind: 'autoTag', ... })`), so nothing is tagged without approval.
// A suggestion can be renamed, mapped to a live tag (or back to a new one), merged into another
// (its repositories join that one's, and it assigns nothing itself), accepted or rejected. Merges
// stay one level deep: what was merged into an item follows it when it is merged in turn. Pure
// functions over immutable values.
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
  return suggestions.map((suggestion) => ({
    key: suggestion.normalized,
    term: suggestion.name,
    name: suggestion.name,
    existingTagId: suggestion.existingTagId,
    kinds: suggestion.kinds,
    repoIds: suggestion.repoIds,
    decision: 'pending',
    mergedInto: null,
  }));
}

function withItem(
  items: readonly ReviewItem[],
  key: string,
  change: (item: ReviewItem) => ReviewItem,
): readonly ReviewItem[] {
  return items.map((item) => (item.key === key ? change(item) : item));
}

/** Merges `key` into `into` (or back on its own), and what was merged into `key` follows it. */
function merge(items: readonly ReviewItem[], key: string, into: string | null) {
  const target = into === key ? null : into;
  return items.map((item) => {
    if (item.key === key) {
      return { ...item, mergedInto: target };
    }
    return target !== null && item.mergedInto === key ? { ...item, mergedInto: target } : item;
  });
}

export function reviewReducer(
  items: readonly ReviewItem[],
  action: ReviewAction,
): readonly ReviewItem[] {
  switch (action.kind) {
    case 'rename':
      return withItem(items, action.key, (item) => ({ ...item, name: action.name }));
    case 'map':
      return withItem(items, action.key, (item) => ({ ...item, existingTagId: action.tagId }));
    case 'decide':
      return withItem(items, action.key, (item) => ({ ...item, decision: action.decision }));
    case 'merge':
      return merge(items, action.key, action.into);
  }
}

/** The accepted items on their own, each with the repositories of what was merged into it. */
export function acceptedAssignments(items: readonly ReviewItem[]): readonly AutoTagAssignment[] {
  return items
    .filter((item) => item.mergedInto === null && item.decision === 'accepted')
    .map((item) => {
      const joined = items.filter((other) => other.mergedInto === item.key);
      const repoIds = [...new Set([...item.repoIds, ...joined.flatMap((other) => other.repoIds)])];
      const tag = item.existingTagId === null ? { name: item.name } : { id: item.existingTagId };
      return { tag, repoIds };
    });
}

/** How many accepted items stand on their own (the tags the preview will show). */
export function acceptedCount(items: readonly ReviewItem[]): number {
  return acceptedAssignments(items).length;
}
