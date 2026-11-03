// NFR-04 and T2.14: search, filters and sort over 10,000 repositories within 50 ms (three times
// that when CI is set, because shared runners are slower and noisier). Building the views happens
// once per data change and is left out of the timing; each case runs once to warm up, then the
// median of five runs is compared with the budget.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import type { Repo } from '@/shared/db/types';
import { DEFAULT_FILTERS } from './filters';
import { DEFAULT_QUERY, type RepoQuery } from './query-state';
import { buildRepoViews } from './repo-view';
import { queryRepos } from './search';

const COUNT = 10_000;
const BUDGET_MS = process.env.CI === undefined ? 50 : 150;
const ROUNDS = 5;
const HOUR_MS = 3_600_000;
const START = Date.UTC(2020, 0, 1);

const WORDS = ['parser', 'cli', 'dashboard', 'ספרייה', 'כלים', 'שרת', 'graph', 'editor'];
const LANGUAGES = ['TypeScript', 'Go', 'Rust', 'Python', 'C++', null];

function word(index: number): string {
  return WORDS[index % WORDS.length] ?? 'misc';
}

function syntheticRepo(index: number): Repo {
  const owned = index % 4 === 0;
  return sampleRepo({
    id: index + 1,
    nodeId: `R_example_${String(index + 1)}`,
    fullName: `example-org/${word(index * 3)}-repo-${String(index)}`,
    description: `${word(index)} and ${word(Math.floor(index / 8))}, project ${String(index)}`,
    topics: [word(index * 7), `topic-${String(index % 50)}`],
    language: LANGUAGES[index % LANGUAGES.length] ?? null,
    stargazersCount: (index * 7919) % 50_000,
    isFork: index % 7 === 0,
    isArchived: index % 11 === 0,
    isPrivate: index % 13 === 0,
    starredAt: owned ? null : new Date(START + index * HOUR_MS).toISOString(),
    pushedAt: new Date(START + ((index * 37) % COUNT) * HOUR_MS).toISOString(),
    sources: { starred: !owned, owned },
    status: index % 17 === 0 ? 'gone' : 'active',
  });
}

const views = buildRepoViews(Array.from({ length: COUNT }, (_, index) => syntheticRepo(index)));

function medianMs(run: () => unknown): number {
  run();
  const times = Array.from({ length: ROUNDS }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).toSorted((a, b) => a - b);
  return times[Math.floor(ROUNDS / 2)] ?? Number.POSITIVE_INFINITY;
}

const cases: readonly [string, RepoQuery][] = [
  [
    'a Hebrew and English text query with filters, sorted by stars',
    {
      text: 'כלים parser',
      filters: { ...DEFAULT_FILTERS, fork: 'exclude', languages: ['TypeScript', 'Go', 'Rust'] },
      sort: { key: 'stars', direction: 'desc' },
    },
  ],
  ['the default query: every active repository by starred date', DEFAULT_QUERY],
  [
    'every repository, gone ones too, sorted by name',
    {
      ...DEFAULT_QUERY,
      filters: { ...DEFAULT_FILTERS, gone: 'any' },
      sort: { key: 'name', direction: 'asc' },
    },
  ],
  [
    'a one-letter query that matches most repositories, sorted by last push',
    { ...DEFAULT_QUERY, text: 'r', sort: { key: 'pushed', direction: 'desc' } },
  ],
];

describe(`queryRepos over ${String(COUNT)} repositories`, () => {
  it.for(cases)('runs %s within the budget', async ([, query], { annotate }) => {
    const result = queryRepos(views, query);
    const elapsed = medianMs(() => queryRepos(views, query));
    await annotate(`median ${elapsed.toFixed(1)} ms for ${String(result.length)} results`);

    expect(result.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThanOrEqual(BUDGET_MS);
  });
});
