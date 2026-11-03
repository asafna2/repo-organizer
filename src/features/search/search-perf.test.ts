// NFR-04 and T2.14: search, filters and sort over 10,000 repositories within 50 ms (three times
// that when CI is set, because shared runners are slower and noisier). Building the views happens
// once per data change and is left out of the timing; each case runs once to warm up, then the
// median of five runs is compared with the budget.
import { describe, expect, it } from 'vitest';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { countUnsorted } from '@/features/folders/unsorted';
import { ownerGroups } from '@/features/owners/owner-groups';
import type { Folder, FolderItem, FollowUp, Link, Repo, RepoTag, Tag } from '@/shared/db/types';
import { dueCounts } from './due-filter';
import { DEFAULT_FILTERS, folderCounts } from './filters';
import { DEFAULT_QUERY, type RepoQuery } from './query-state';
import { buildRepoViews, indexUserData } from './repo-view';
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

function ownerOf(index: number): string {
  return index % 4 === 0 ? 'example-user' : `example-org-${String(index % 25)}`;
}

function syntheticRepo(index: number): Repo {
  const owned = index % 4 === 0;
  return sampleRepo({
    id: index + 1,
    nodeId: `R_example_${String(index + 1)}`,
    ownerLogin: ownerOf(index),
    fullName: `${ownerOf(index)}/${word(index * 3)}-repo-${String(index)}`,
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

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-perf' };
const TAG_COUNT = 40;

const tags: readonly Tag[] = Array.from({ length: TAG_COUNT }, (_, index) => ({
  id: `tag-${String(index)}`,
  name: `${word(index)}-${String(index)}`,
  normalized: `${word(index)}-${String(index)}`,
  color: null,
  ...META,
}));

// Phase 3 user data on the synthetic corpus: two tags on half of the repositories, a note of a
// few hundred characters on a third, two links on a fifth and the saved state on one in thirty.
function userDataOf(index: number) {
  const repoId = index + 1;
  const tagIds =
    index % 2 === 0
      ? [`tag-${String(index % TAG_COUNT)}`, `tag-${String((index * 7) % TAG_COUNT)}`]
      : [];
  const body = `${word(index)} ${'הערה ארוכה על הפרויקט, '.repeat(10)} note ${String(index)}`;
  const linkOf = (n: number): Link => ({
    id: `link-${String(repoId)}-${String(n)}`,
    repoId,
    folderId: null,
    url: `https://docs.example.com/research/${String(index)}/${String(n)}?view=full`,
    title: `${word(index + n)} research ${String(n)}`,
    position: 1024 * (n + 1),
    createdAt: META.updatedAt,
    ...META,
  });
  return {
    repoTags: [...new Set(tagIds)].map((tagId): RepoTag => ({
      repoId,
      tagId,
      origin: 'manual',
      ...META,
    })),
    notes: index % 3 === 0 ? [{ repoId, body, ...META }] : [],
    links: index % 5 === 0 ? [linkOf(0), linkOf(1)] : [],
    savedRepos:
      index % 30 === 0
        ? [
            {
              repoId,
              nodeId: null,
              fullName: `example-org/r-${String(index)}`,
              savedAt: META.updatedAt,
              importBatchId: null,
              ...META,
            },
          ]
        : [],
  };
}

// Phase 4: 200 folders, 20 at the top level with 3 subfolders each and 2 more below each of
// those; a third of the repositories sit in a level 3 folder and a seventh in a level 2 one.
const TOPS = 20;
const tops = Array.from({ length: TOPS }, (_, top) => `f-${String(top)}`);
const mids = tops.flatMap((top) => [0, 1, 2].map((mid) => `${top}-${String(mid)}`));
const leaves = mids.flatMap((mid) => [0, 1].map((leaf) => `${mid}-${String(leaf)}`));
const folders: readonly Folder[] = [
  ...tops.map((id) => folderFixture(id)),
  ...mids.map((id) => folderFixture(id, { parentId: id.slice(0, id.lastIndexOf('-')) })),
  ...leaves.map((id) => folderFixture(id, { parentId: id.slice(0, id.lastIndexOf('-')) })),
];
const folderItems: readonly FolderItem[] = Array.from({ length: COUNT }, (_, index) => [
  ...(index % 3 === 0
    ? [folderItemFixture(leaves[(index / 3) % leaves.length] ?? 'f-0', index + 1)]
    : []),
  ...(index % 7 === 0 ? [folderItemFixture(mids[index % mids.length] ?? 'f-0', index + 1)] : []),
]).flat();

// Phase 5: an open follow-up on a quarter of the repositories, from 60 days ago to 60 days ahead.
const NOW = Date.parse('2026-11-03T10:00:00.000Z');
const CONTEXT = { now: NOW, timeZone: 'Asia/Jerusalem' };

function followUpOf(index: number): readonly FollowUp[] {
  if (index % 4 !== 1) {
    return [];
  }
  const fireAt = new Date(NOW + ((index % 121) - 60) * 24 * HOUR_MS).toISOString();
  const followUp: FollowUp = {
    ...{ repoId: index + 1, dueAt: fireAt, snoozedUntil: null, nextFireAt: fireAt },
    ...{ reason: null, status: 'open', lastNotifiedAt: null, ...META },
  };
  return [followUp];
}

const perRepo = Array.from({ length: COUNT }, (_, index) => userDataOf(index));
const userData = indexUserData({
  tags,
  repoTags: perRepo.flatMap((data) => data.repoTags),
  notes: perRepo.flatMap((data) => data.notes),
  links: perRepo.flatMap((data) => data.links),
  savedRepos: perRepo.flatMap((data) => data.savedRepos),
  folders,
  folderItems,
  followUps: Array.from({ length: COUNT }, (_, index) => followUpOf(index)).flat(),
});

const views = buildRepoViews(
  Array.from({ length: COUNT }, (_, index) => syntheticRepo(index)),
  userData,
);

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
  [
    'a Hebrew word of the notes with a two-tag "all" filter (Phase 3)',
    {
      ...DEFAULT_QUERY,
      text: 'הפרויקט',
      filters: { ...DEFAULT_FILTERS, tags: ['tag-2', 'tag-14'], tagMode: 'all' },
    },
  ],
  [
    'a link host and title query over saved and starred repositories (Phase 3)',
    {
      ...DEFAULT_QUERY,
      text: 'docs.example research',
      filters: { ...DEFAULT_FILTERS, sources: ['starred', 'saved'], gone: 'any' },
    },
  ],
  [
    'the untagged repositories with any tag filter mode, by name (Phase 3)',
    {
      ...DEFAULT_QUERY,
      filters: { ...DEFAULT_FILTERS, untagged: true },
      sort: { key: 'name', direction: 'asc' },
    },
  ],
  [
    'a top-level folder with all of its subfolders and a text query (Phase 4)',
    { ...DEFAULT_QUERY, text: 'repo', filters: { ...DEFAULT_FILTERS, folder: 'f-3' } },
  ],
  [
    'the unsorted queue, by name (Phase 4)',
    {
      ...DEFAULT_QUERY,
      filters: { ...DEFAULT_FILTERS, unsorted: true },
      sort: { key: 'name', direction: 'asc' },
    },
  ],
  [
    'one owner of many (Phase 4)',
    { ...DEFAULT_QUERY, filters: { ...DEFAULT_FILTERS, owner: 'EXAMPLE-ORG-7' } },
  ],
  [
    'the overdue follow-ups, by follow-up date (Phase 5)',
    {
      ...DEFAULT_QUERY,
      filters: { ...DEFAULT_FILTERS, due: 'overdue' },
      sort: { key: 'due', direction: 'asc' },
    },
  ],
  [
    'the next 7 days of follow-ups (Phase 5)',
    { ...DEFAULT_QUERY, filters: { ...DEFAULT_FILTERS, due: 'week' } },
  ],
];

const counters: readonly [string, () => number][] = [
  ['the unique repositories of each of the 200 folders', () => folderCounts(views).size],
  ['the unsorted queue', () => countUnsorted(views)],
  ['the owner groups (Phase 4)', () => ownerGroups(views).shown.length],
  ['the due groups (Phase 5)', () => dueCounts(views, CONTEXT).scheduled],
];

describe(`queryRepos over ${String(COUNT)} repositories`, () => {
  it.for(cases)('runs %s within the budget', async ([, query], { annotate }) => {
    const result = queryRepos(views, query, CONTEXT);
    const elapsed = medianMs(() => queryRepos(views, query, CONTEXT));
    await annotate(`median ${elapsed.toFixed(1)} ms for ${String(result.length)} results`);

    expect(result.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThanOrEqual(BUDGET_MS);
  });

  it.for(counters)('counts %s within the budget', async ([, count], { annotate }) => {
    const total = count();
    const elapsed = medianMs(count);
    await annotate(`median ${elapsed.toFixed(1)} ms for ${String(total)}`);

    expect(total).toBeGreaterThan(0);
    expect(elapsed).toBeLessThanOrEqual(BUDGET_MS);
  });

  it('gives each folder the unique repositories of its subtree', () => {
    const counts = folderCounts(views);

    expect(counts.size).toBe(folders.length);
    expect(counts.get('f-0') ?? 0).toBeGreaterThanOrEqual(counts.get('f-0-0') ?? 0);
  });
});
