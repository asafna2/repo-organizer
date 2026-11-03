import { describe, expect, it } from 'vitest';
import type { TagSuggestion } from './suggest-tags';
import { acceptedAssignments, reviewItemsOf, reviewReducer, type ReviewItem } from './review-state';

// T6.10, FR-11, D20: the auto-tag review over the suggestions of one round. Every suggestion
// starts undecided; only accepted ones become assignments for the bulk plan, so nothing is tagged
// without approval. A suggestion can be renamed, mapped to a live tag or back to a new one, merged
// into another (its repositories join that one's), accepted or rejected. Pure and immutable.

function suggestion(name: string, repoIds: readonly number[], existingTagId: string | null = null) {
  const result: TagSuggestion = {
    name,
    normalized: name.toLowerCase(),
    existingTagId,
    kinds: ['topic'],
    matchCount: repoIds.length,
    repoIds,
  };
  return Object.freeze(result);
}

const SUGGESTIONS = Object.freeze([
  suggestion('react-native', [1, 2, 3, 4, 5], 'tag-rn'),
  suggestion('cli', [1, 2, 6, 7, 8]),
  suggestion('rust', [9, 10, 11, 12, 13]),
]);

function decide(
  items: readonly ReviewItem[],
  key: string,
  decision: ReviewItem['decision'],
): readonly ReviewItem[] {
  return reviewReducer(items, { kind: 'decide', key, decision });
}

describe('the auto-tag review state', () => {
  it('starts with every suggestion undecided, named and mapped as suggested', () => {
    const items = reviewItemsOf(SUGGESTIONS);

    expect(items.map((item) => [item.key, item.name, item.existingTagId, item.decision])).toEqual([
      ['react-native', 'react-native', 'tag-rn', 'pending'],
      ['cli', 'cli', null, 'pending'],
      ['rust', 'rust', null, 'pending'],
    ]);
    expect(acceptedAssignments(items)).toEqual([]);
  });

  it('assigns only what was accepted: a mapped tag by id, a new one by its edited name', () => {
    const items = [
      { kind: 'decide', key: 'react-native', decision: 'accepted' },
      { kind: 'rename', key: 'cli', name: 'command-line' },
      { kind: 'decide', key: 'cli', decision: 'accepted' },
      { kind: 'decide', key: 'rust', decision: 'rejected' },
    ].reduce(
      (state, action) => reviewReducer(state, action as Parameters<typeof reviewReducer>[1]),
      reviewItemsOf(SUGGESTIONS),
    );

    expect(acceptedAssignments(items)).toEqual([
      { tag: { id: 'tag-rn' }, repoIds: [1, 2, 3, 4, 5] },
      { tag: { name: 'command-line' }, repoIds: [1, 2, 6, 7, 8] },
    ]);
  });

  it('maps a suggestion to a live tag and back to a new tag', () => {
    const mapped = reviewReducer(reviewItemsOf(SUGGESTIONS), {
      kind: 'map',
      key: 'cli',
      tagId: 'tag-shell',
    });
    const accepted = decide(mapped, 'cli', 'accepted');
    expect(acceptedAssignments(accepted)).toEqual([
      { tag: { id: 'tag-shell' }, repoIds: [1, 2, 6, 7, 8] },
    ]);

    const back = reviewReducer(accepted, { kind: 'map', key: 'cli', tagId: null });
    expect(acceptedAssignments(back)).toEqual([{ tag: { name: 'cli' }, repoIds: [1, 2, 6, 7, 8] }]);
  });

  it('merges a suggestion into another: its repositories join, and it assigns nothing itself', () => {
    const merged = reviewReducer(reviewItemsOf(SUGGESTIONS), {
      kind: 'merge',
      key: 'cli',
      into: 'react-native',
    });
    const accepted = decide(decide(merged, 'react-native', 'accepted'), 'cli', 'accepted');

    expect(acceptedAssignments(accepted)).toEqual([
      { tag: { id: 'tag-rn' }, repoIds: [1, 2, 3, 4, 5, 6, 7, 8] },
    ]);
    const unmerged = reviewReducer(accepted, { kind: 'merge', key: 'cli', into: null });
    expect(acceptedAssignments(unmerged)).toHaveLength(2);
  });

  it('keeps merges one level deep: what was merged into a merged item follows it', () => {
    const items = [
      { kind: 'merge', key: 'rust', into: 'cli' },
      { kind: 'merge', key: 'cli', into: 'react-native' },
      { kind: 'decide', key: 'react-native', decision: 'accepted' },
    ].reduce(
      (state, action) => reviewReducer(state, action as Parameters<typeof reviewReducer>[1]),
      reviewItemsOf(SUGGESTIONS),
    );

    expect(items.find((item) => item.key === 'rust')?.mergedInto).toBe('react-native');
    expect(acceptedAssignments(items)[0]?.repoIds).toHaveLength(13);
  });

  it('assigns nothing for a rejected suggestion, and never changes the items it gets', () => {
    const items = reviewItemsOf(SUGGESTIONS);
    const frozen = Object.freeze([...items]);
    const rejected = decide(frozen, 'rust', 'rejected');

    expect(acceptedAssignments(rejected)).toEqual([]);
    expect(frozen.map((item) => item.decision)).toEqual(['pending', 'pending', 'pending']);
    expect(rejected).not.toBe(frozen);
  });
});
