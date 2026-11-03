import { describe, expect, it } from 'vitest';
import { countTerms } from './topic-frequency';

// T6.09: how many repositories carry each topic or language (FR-11). A term is the tag key of the
// topic or language (tag-normalize.ts), so `TypeScript` the language and `typescript` the topic
// are one term, and a repository counts once per term.

const repo = (id: number, topics: readonly string[], language: string | null = null) => ({
  id,
  topics,
  language,
});

describe('countTerms', () => {
  it('counts the repositories of every topic, most used first, then by term', () => {
    const counts = countTerms([
      repo(1, ['cli', 'rust']),
      repo(2, ['cli']),
      repo(3, ['rust', 'cli']),
      repo(4, ['wasm']),
    ]);

    expect(counts.map(({ term, repoIds }) => [term, repoIds])).toEqual([
      ['cli', [1, 2, 3]],
      ['rust', [1, 3]],
      ['wasm', [4]],
    ]);
  });

  it('joins a language and a topic of the same key, and keeps the language spelling', () => {
    const counts = countTerms([
      repo(1, ['typescript'], 'TypeScript'),
      repo(2, [], 'TypeScript'),
      repo(3, ['typescript']),
    ]);

    expect(counts).toEqual([
      {
        term: 'typescript',
        label: 'TypeScript',
        kinds: ['language', 'topic'],
        repoIds: [1, 2, 3],
      },
    ]);
  });

  it('counts a repository once when a topic repeats', () => {
    expect(countTerms([repo(1, ['cli', 'CLI', ' cli '])])).toEqual([
      { term: 'cli', label: 'cli', kinds: ['topic'], repoIds: [1] },
    ]);
  });

  it('skips blank topics and repositories without a language', () => {
    expect(countTerms([repo(1, ['', '  ']), repo(2, [], null)])).toEqual([]);
  });

  it('never changes the repositories it was given', () => {
    const repos = Object.freeze([Object.freeze(repo(1, Object.freeze(['b', 'a'])))]);

    countTerms(repos);

    expect(repos[0]?.topics).toEqual(['b', 'a']);
  });
});
