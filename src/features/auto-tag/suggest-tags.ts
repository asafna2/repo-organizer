// Tag suggestions from topics and languages (FR-11, T6.09, D20).
import type { Tag } from '@/shared/db/types';
import type { TermKind, TermSource } from './topic-frequency';

export interface SuggestSource extends TermSource {
  readonly tagIds: readonly string[];
}

export interface TagSuggestion {
  readonly name: string;
  readonly normalized: string;
  readonly existingTagId: string | null;
  readonly kinds: readonly TermKind[];
  readonly matchCount: number;
  readonly repoIds: readonly number[];
}

export interface SuggestOptions {
  readonly minRepos?: number;
  readonly maxSuggestions?: number;
}

export const AUTO_TAG_LIMITS = { minRepos: 5, maxSuggestions: 30 } as const;

function notImplemented(): never {
  throw new Error('not implemented');
}

export const suggestTags: (
  repos: readonly SuggestSource[],
  tags: readonly Tag[],
  options?: SuggestOptions,
) => readonly TagSuggestion[] = notImplemented;
