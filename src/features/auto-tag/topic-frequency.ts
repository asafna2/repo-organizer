// How many repositories carry each topic or language (FR-11, T6.09): the input of the tag
// suggestions. A term is the tag key of a topic or language (tags/tag-normalize.ts) with its
// separators folded (review L4), so the language `TypeScript` and the topic `typescript` are one
// term, as are the language `Vim Script` and the topic `vim-script`, shown in the language's
// spelling; a repository counts once per term. Pure: the repositories are only read.
import { cleanTagName, normalizeTagName } from '@/features/tags/tag-normalize';

/**
 * The key that terms and tags are matched on (review L4): the tag key with every run of hyphens,
 * underscores and spaces as one space, so `react-native` meets the tag `React Native`.
 */
export function foldKey(normalized: string): string {
  return normalized.replace(/[-_\s]+/gu, ' ').trim();
}

export interface TermSource {
  readonly id: number;
  readonly topics: readonly string[];
  readonly language: string | null;
}

export type TermKind = 'language' | 'topic';

export interface TermCount {
  /** The folded tag key of the term (foldKey). */
  readonly term: string;
  /** How to show it: the language's spelling when a language has it, else the first topic's. */
  readonly label: string;
  /** Where it came from, `language` first. */
  readonly kinds: readonly TermKind[];
  /** The repositories that carry it, ascending, each once. */
  readonly repoIds: readonly number[];
}

interface Mention {
  readonly term: string;
  readonly label: string;
  readonly kind: TermKind;
  readonly repoId: number;
}

function mentionsOf(repo: TermSource): readonly Mention[] {
  const language =
    repo.language === null ? [] : [{ value: repo.language, kind: 'language' as const }];
  const topics = repo.topics.map((value) => ({ value, kind: 'topic' as const }));
  return [...language, ...topics].flatMap(({ value, kind }) => {
    const term = foldKey(normalizeTagName(value));
    return term === '' ? [] : [{ term, label: cleanTagName(value), kind, repoId: repo.id }];
  });
}

function toCount(term: string, mentions: readonly Mention[]): TermCount {
  const language = mentions.find((mention) => mention.kind === 'language');
  const kinds: readonly TermKind[] = (['language', 'topic'] as const).filter((kind) =>
    mentions.some((mention) => mention.kind === kind),
  );
  return {
    term,
    label: (language ?? mentions[0])?.label ?? term,
    kinds,
    repoIds: [...new Set(mentions.map((mention) => mention.repoId))].toSorted((a, b) => a - b),
  };
}

/** Every term with its repositories: the most used first, ties by term. */
export function countTerms(repos: readonly TermSource[]): readonly TermCount[] {
  const byTerm = Map.groupBy(repos.flatMap(mentionsOf), (mention) => mention.term);
  return [...byTerm]
    .map(([term, mentions]) => toCount(term, mentions))
    .toSorted(
      (a, b) =>
        b.repoIds.length - a.repoIds.length || (a.term < b.term ? -1 : a.term > b.term ? 1 : 0),
    );
}
