// Tag suggestions from topics and languages (FR-11, T6.09, D20). A term is offered when at least
// `minRepos` repositories carry it (5 by default), and a round offers at most 30 terms, the most
// used first: the guard against the noise BGSM #9 showed with hundreds of topics (R11). A term
// that is the key of a live tag, separators folded (review L4: `react-native` is the tag `React
// Native`), maps to that tag, so accepting it never makes a second spelling, and is offered only
// for the repositories that lack it; a term every repository already has is dropped. A term that is not a valid tag name (topics may have 50 characters, tags 40) is
// skipped. Nothing is applied here: the review (T6.10) sends what the user accepts through the
// bulk plan, its preview and the undo log. D63: a repository is offered no tag it shows already,
// an own fork's original tags included (`shownTagIds`); the terms come from topics and languages
// only, never from tags.
import { parseTagName } from '@/features/tags/tag-normalize';
import type { Tag } from '@/shared/db/types';
import { isLive } from '@/shared/sync-meta/sync-meta';
import {
  countTerms,
  foldKey,
  type TermCount,
  type TermKind,
  type TermSource,
} from './topic-frequency';

export interface SuggestSource extends TermSource {
  /** The live tags the repository shows: its own, and on an own fork its original's (D63). */
  readonly shownTagIds: readonly string[];
}

export interface TagSuggestion {
  /** The tag's name and key: the live tag's own when the term maps to one. */
  readonly name: string;
  readonly normalized: string;
  /** The live tag the term maps to (separators folded); null when accepting it creates a tag. */
  readonly existingTagId: string | null;
  readonly kinds: readonly TermKind[];
  /** How many repositories carry the term: at least `minRepos`. */
  readonly matchCount: number;
  /** The repositories that would get the tag: those that carry the term and lack the tag. */
  readonly repoIds: readonly number[];
}

export interface SuggestOptions {
  /** At least 2; 5 by default (D20). */
  readonly minRepos?: number;
  /** At most 30, the cap of D20, which is also the default. */
  readonly maxSuggestions?: number;
}

/** D20: at least 5 repositories per term, at most 30 suggestions per round. */
export const AUTO_TAG_LIMITS = { minRepos: 5, maxSuggestions: 30 } as const;

const MIN_THRESHOLD = 2;

function limitsOf(options: SuggestOptions): { readonly min: number; readonly max: number } {
  const min = Math.max(MIN_THRESHOLD, Math.floor(options.minRepos ?? AUTO_TAG_LIMITS.minRepos));
  const requested = Math.floor(options.maxSuggestions ?? AUTO_TAG_LIMITS.maxSuggestions);
  return { min, max: Math.min(AUTO_TAG_LIMITS.maxSuggestions, Math.max(0, requested)) };
}

function toSuggestion(
  count: TermCount,
  liveTags: ReadonlyMap<string, Tag>,
  tagsByRepo: ReadonlyMap<number, ReadonlySet<string>>,
): TagSuggestion | null {
  const parsed = parseTagName(count.label);
  if (!parsed.success) {
    return null;
  }
  const existing = liveTags.get(count.term) ?? null;
  const repoIds =
    existing === null
      ? count.repoIds
      : count.repoIds.filter((id) => tagsByRepo.get(id)?.has(existing.id) !== true);
  return repoIds.length === 0
    ? null
    : {
        name: existing?.name ?? parsed.data.name,
        normalized: existing?.normalized ?? parsed.data.normalized,
        existingTagId: existing?.id ?? null,
        kinds: count.kinds,
        matchCount: count.repoIds.length,
        repoIds,
      };
}

/** The suggestions of one round: the most used terms first, then by tag key. */
export function suggestTags(
  repos: readonly SuggestSource[],
  tags: readonly Tag[],
  options: SuggestOptions = {},
): readonly TagSuggestion[] {
  const { min, max } = limitsOf(options);
  const liveTags = new Map(tags.filter(isLive).map((tag) => [foldKey(tag.normalized), tag]));
  const tagsByRepo = new Map(repos.map((repo) => [repo.id, new Set(repo.shownTagIds)]));
  return countTerms(repos)
    .filter((count) => count.repoIds.length >= min)
    .flatMap((count) => {
      const suggestion = toSuggestion(count, liveTags, tagsByRepo);
      return suggestion === null ? [] : [suggestion];
    })
    .slice(0, max);
}
