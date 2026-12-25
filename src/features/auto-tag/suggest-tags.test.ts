import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { ownFork, statusOf } from '../../../tests/support/forks';
import { tagging } from '../../../tests/support/sync-data';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import type { Tag } from '@/shared/db/types';
import { AUTO_TAG_LIMITS, suggestTags, type SuggestSource } from './suggest-tags';

// T6.09, FR-11, D20: tag suggestions from topics and languages. A term needs at least 5
// repositories, a round has at most 30 suggestions, and a term that is already a live tag maps to
// that tag and is offered only for the repositories that lack it. Nothing is ever applied here:
// the review (T6.10) applies what the user accepts through the bulk plan, preview and undo.

const META = { updatedAt: '2026-11-03T09:30:00.000Z', deletedAt: null, deviceId: 'device-1' };

function tag(id: string, name: string, deletedAt: string | null = null): Tag {
  return { id, name, normalized: name.toLowerCase(), color: null, ...META, deletedAt };
}

function source(
  id: number,
  topics: readonly string[],
  language: string | null = null,
  shownTagIds: readonly string[] = [],
): SuggestSource {
  return { id, topics, language, shownTagIds };
}

/** `count` repositories with ids from `firstId` that all carry `topic`. */
function carrying(topic: string, count: number, firstId: number): readonly SuggestSource[] {
  return Array.from({ length: count }, (_, index) => source(firstId + index, [topic]));
}

/**
 * The regression fixture of BGSM #9: 800 different topics over 400 repositories, at most 20
 * topics each. Topic i is on (i mod 12) + 1 repositories, so about two thirds pass the threshold.
 */
function eightHundredTopics(): readonly SuggestSource[] {
  const repoCount = 400;
  const topicsByRepo = Array.from({ length: 800 }, (_, topic) => topic).reduce<
    readonly (readonly string[])[]
  >(
    (assigned, topic) => {
      const uses = (topic % 12) + 1;
      const offset = assigned.reduce((total, topics) => total + topics.length, 0);
      const targets = new Set(Array.from({ length: uses }, (_, use) => (offset + use) % repoCount));
      return assigned.map((topics, index) =>
        targets.has(index) ? [...topics, `topic-${String(topic).padStart(3, '0')}`] : topics,
      );
    },
    Array.from({ length: repoCount }, () => []),
  );
  return topicsByRepo.map((topics, index) => source(index + 1, topics));
}

describe('suggestTags', () => {
  it('keeps the defaults of D20: at least 5 repositories, at most 30 suggestions', () => {
    expect(AUTO_TAG_LIMITS).toEqual({ minRepos: 5, maxSuggestions: 30 });
  });

  it('returns at most 30 suggestions for 800 topics, all above the threshold (BGSM #9)', () => {
    const repos = eightHundredTopics();
    expect(repos.every((repo) => repo.topics.length <= 20)).toBe(true);
    expect(new Set(repos.flatMap((repo) => repo.topics)).size).toBe(800);

    const suggestions = suggestTags(repos, []);

    expect(suggestions).toHaveLength(30);
    expect(suggestions.every((item) => item.matchCount >= 5)).toBe(true);
    expect(suggestions.every((item) => item.matchCount === 12)).toBe(true);
    const names = suggestions.map((item) => item.name);
    expect(names).toEqual(names.toSorted());
  });

  it('offers a topic of 5 repositories and not one of 4', () => {
    const repos = [...carrying('cli', 5, 1), ...carrying('wasm', 4, 10)];

    const suggestions = suggestTags(repos, []);

    expect(suggestions).toEqual([
      {
        name: 'cli',
        normalized: 'cli',
        existingTagId: null,
        kinds: ['topic'],
        matchCount: 5,
        repoIds: [1, 2, 3, 4, 5],
      },
    ]);
  });

  it('orders by the number of repositories, then by name', () => {
    const repos = [...carrying('zig', 6, 1), ...carrying('cli', 5, 10), ...carrying('api', 5, 20)];

    expect(suggestTags(repos, []).map((item) => item.name)).toEqual(['zig', 'api', 'cli']);
  });

  it('suggests a language, joined with the topic of the same key', () => {
    const repos = [
      source(1, [], 'Rust'),
      source(2, [], 'Rust'),
      source(3, ['rust']),
      source(4, ['rust'], 'Rust'),
      source(5, [], 'Rust'),
    ];

    expect(suggestTags(repos, [])).toEqual([
      {
        name: 'Rust',
        normalized: 'rust',
        existingTagId: null,
        kinds: ['language', 'topic'],
        matchCount: 5,
        repoIds: [1, 2, 3, 4, 5],
      },
    ]);
  });

  it('maps a term to the live tag of that key and offers it only where it is missing', () => {
    const cli = tag('tag-cli', 'CLI');
    const repos = [
      source(1, ['cli'], null, ['tag-cli']),
      source(2, ['cli'], null, ['tag-cli']),
      ...carrying('cli', 4, 3),
    ];

    expect(suggestTags(repos, [cli])).toEqual([
      {
        name: 'CLI',
        normalized: 'cli',
        existingTagId: 'tag-cli',
        kinds: ['topic'],
        matchCount: 6,
        repoIds: [3, 4, 5, 6],
      },
    ]);
  });

  it('maps a hyphenated topic to the live tag spelled with a space (review L4)', () => {
    const rn = tag('tag-rn', 'React Native');
    const repos = [
      source(1, ['react-native'], null, ['tag-rn']),
      ...carrying('react-native', 5, 2),
    ];

    expect(suggestTags(repos, [rn])).toEqual([
      {
        name: 'React Native',
        normalized: 'react native',
        existingTagId: 'tag-rn',
        kinds: ['topic'],
        matchCount: 6,
        repoIds: [2, 3, 4, 5, 6],
      },
    ]);
  });

  it('joins a language and a topic that differ only in separators into one term', () => {
    const repos = [
      ...Array.from({ length: 3 }, (_, index) => source(index + 1, [], 'Vim Script')),
      ...carrying('vim-script', 2, 10),
      ...carrying('vim_script', 1, 20),
    ];

    const suggestions = suggestTags(repos, []);

    expect(suggestions.map((item) => [item.name, item.matchCount, item.kinds])).toEqual([
      ['Vim Script', 6, ['language', 'topic']],
    ]);
  });

  it('maps a Hebrew term to the Hebrew tag of the same key, separators folded, niqqud kept', () => {
    const open = tag('tag-he', 'קוד פתוח');
    const pointed = tag('tag-niqqud', 'עִבְרִית');
    const repos = [...carrying('קוד-פתוח', 5, 1), ...carrying('עברית', 5, 10)];

    const suggestions = suggestTags(repos, [open, pointed]);

    expect(suggestions.map((item) => [item.name, item.existingTagId])).toEqual([
      ['עברית', null],
      ['קוד פתוח', 'tag-he'],
    ]);
  });

  // D63: an own fork shows its original's tags; a tag it shows is never offered to it.
  it('never offers a fork the tag it shows from its original (D63)', () => {
    const cli = tag('tag-cli', 'CLI');
    const plain = { topics: ['cli'], language: null };
    const repos = [
      sampleRepo({ id: 10, nodeId: 'R_10', fullName: 'example-org/fork-1', ...plain }),
      ownFork(1, plain),
      ...[2, 3, 4, 5, 6].map((id) =>
        sampleRepo({
          id,
          nodeId: `R_${String(id)}`,
          fullName: `example-org/r-${String(id)}`,
          ...plain,
        }),
      ),
    ];
    const data = indexUserData({
      tags: [cli],
      repoTags: [tagging(10, cli.id)],
      forkStatus: [statusOf(1)],
    });
    const offered = (forkTags: boolean) =>
      suggestTags(buildRepoViews(repos, data, { forkTags }), [cli]).map((item) => item.repoIds);

    expect(offered(true)).toEqual([[2, 3, 4, 5, 6]]);
    expect(offered(false)).toEqual([[1, 2, 3, 4, 5, 6]]);
  });

  it('drops a term whose every repository already has the tag', () => {
    const cli = tag('tag-cli', 'cli');
    const repos = Array.from({ length: 5 }, (_, index) =>
      source(index + 1, ['cli'], null, ['tag-cli']),
    );

    expect(suggestTags(repos, [cli])).toEqual([]);
  });

  it('treats a deleted tag as no tag: the suggestion is new (create revives the record)', () => {
    const deleted = tag('tag-cli', 'cli', META.updatedAt);

    const [suggestion] = suggestTags(carrying('cli', 5, 1), [deleted]);

    expect(suggestion?.existingTagId).toBeNull();
  });

  it('skips a topic that is not a valid tag name (over 40 characters)', () => {
    const long = 'a'.repeat(41);

    expect(suggestTags(carrying(long, 6, 1), [])).toEqual([]);
  });

  it('takes a lower threshold or cap, but never more than 30 suggestions', () => {
    const repos = eightHundredTopics();

    expect(suggestTags(carrying('cli', 2, 1), [], { minRepos: 2 })).toHaveLength(1);
    expect(suggestTags(repos, [], { maxSuggestions: 5 })).toHaveLength(5);
    expect(suggestTags(repos, [], { maxSuggestions: 500 })).toHaveLength(30);
    expect(suggestTags(carrying('cli', 1, 1), [], { minRepos: 0 })).toEqual([]);
  });
});
