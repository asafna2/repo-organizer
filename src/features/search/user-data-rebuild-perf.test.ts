// Review M8 (Phase 3 UI review, with L6 of the logic review): every write of user data (a note
// autosave, a tag, a link) makes the library index the user data again (indexUserData) and build
// its 10,000 views again (buildRepoViews), on the main thread. This measures both with realistic
// data: 10,000 repositories, three tags on most, a note on a third (about 1,500 characters, and
// 100 at the 20,000 limit), links on a fifth and ten on 200. Each step runs once to warm up, then
// the median of five runs is reported. The rebuild costs more than the 50 ms budget of NFR-04, so
// the library reads the user data at most once per USER_DATA_READ_INTERVAL_MS outside a sync too
// (LibraryRoute), while the open note reads its own record live (use-note-draft.ts). The test
// keeps one rebuild well inside that interval, so at most a small share of the main thread goes to
// rebuilding while the user types. D63: 100 of the repositories (the most a fork check takes, D57)
// are own forks of others in the library, and the views give them their original's tags.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { USER_DATA_READ_INTERVAL_MS } from '@/features/dashboard-ui/read-rhythm';
import type { ForkStatus, Link, Note, Repo, RepoTag, Tag } from '@/shared/db/types';
import { buildRepoViews, indexUserData } from './repo-view';

const COUNT = 10_000;
const TAG_COUNT = 120;
const ROUNDS = 5;
const NOTE_MAX = 20_000;
/** D63: the first FORK_COUNT repositories are own forks of the ones FORK_SHIFT later. */
const FORK_COUNT = 100;
const FORK_SHIFT = 5_000;
// A shared runner (CI) is about three times slower.
const SLOWDOWN = process.env.CI === undefined ? 1 : 3;

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-perf' };
const WORDS = ['parser', 'cli', 'dashboard', 'ספרייה', 'כלים', 'שרת', 'graph', 'editor'];

function word(index: number): string {
  return WORDS[index % WORDS.length] ?? 'misc';
}

function nameOf(index: number): string {
  const owner = index < FORK_COUNT ? 'example-user' : 'example-org';
  return `${owner}/${word(index * 3)}-repo-${String(index)}`;
}

function repoOf(index: number): Repo {
  const fork = index < FORK_COUNT;
  return sampleRepo({
    id: index + 1,
    nodeId: `R_example_${String(index + 1)}`,
    fullName: nameOf(index),
    description: `${word(index)} and ${word(Math.floor(index / 8))}, project ${String(index)}`,
    topics: [word(index * 7), `topic-${String(index % 50)}`, `area-${String(index % 30)}`],
    ...(fork ? { isFork: true, starredAt: null, sources: { starred: false, owned: true } } : {}),
  });
}

/** D63: the status row of own fork `index`, naming its original. */
function forkStatusOf(index: number): ForkStatus {
  const parent = nameOf(index + FORK_SHIFT);
  return {
    repoId: index + 1,
    fullName: nameOf(index),
    parentFullName: parent,
    parentKey: parent.toLowerCase(),
    state: 'behind',
    aheadBy: 0,
    behindBy: 1,
    checkedAt: META.updatedAt,
  };
}

const tags: readonly Tag[] = Array.from({ length: TAG_COUNT }, (_, index) => ({
  id: `tag-${String(index)}`,
  name: `${word(index)}-${String(index)}`,
  normalized: `${word(index)}-${String(index)}`,
  color: null,
  ...META,
}));

function noteOf(index: number): readonly Note[] {
  if (index % 3 !== 0) {
    return [];
  }
  const sentence = `${word(index)} הערה ארוכה על הפרויקט, what to check before using it. `;
  const length = index % 100 === 0 ? NOTE_MAX : 1_500;
  const body = sentence.repeat(Math.ceil(length / sentence.length)).slice(0, length);
  return [{ repoId: index + 1, body, ...META }];
}

function linksOf(index: number): readonly Link[] {
  const count = index % 50 === 0 ? 10 : index % 5 === 0 ? 2 : 0;
  return Array.from({ length: count }, (_, n) => ({
    id: `link-${String(index)}-${String(n)}`,
    repoId: index + 1,
    folderId: null,
    url: `https://docs.example.com/research/${String(index)}/${String(n)}?view=full`,
    title: `${word(index + n)} research ${String(n)}`,
    position: 1024 * (n + 1),
    createdAt: META.updatedAt,
    ...META,
  }));
}

function taggingsOf(index: number): readonly RepoTag[] {
  const ids =
    index % 4 === 3 ? [] : [index % TAG_COUNT, (index * 7) % TAG_COUNT, (index * 13) % TAG_COUNT];
  return [...new Set(ids)].map((n) => ({
    repoId: index + 1,
    tagId: `tag-${String(n)}`,
    origin: 'manual',
    ...META,
  }));
}

const indexes = Array.from({ length: COUNT }, (_, index) => index);
const repos = indexes.map(repoOf);
const records = {
  tags,
  repoTags: indexes.flatMap(taggingsOf),
  notes: indexes.flatMap(noteOf),
  links: indexes.flatMap(linksOf),
  savedRepos: [],
  forkStatus: indexes.slice(0, FORK_COUNT).map(forkStatusOf),
};

function medianMs(run: () => unknown): number {
  run();
  const times = Array.from({ length: ROUNDS }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).toSorted((a, b) => a - b);
  return times[Math.floor(ROUNDS / 2)] ?? Number.POSITIVE_INFINITY;
}

describe(`a user data rebuild over ${String(COUNT)} repositories`, () => {
  it('stays well inside the interval the library reads the user data at', async ({ annotate }) => {
    const data = indexUserData(records);
    const index = medianMs(() => indexUserData(records));
    const views = medianMs(() => buildRepoViews(repos, data, { forkTags: true }));
    const noteChars = records.notes.reduce((sum, note) => sum + note.body.length, 0);
    await annotate(
      `indexUserData ${index.toFixed(1)} ms, buildRepoViews ${views.toFixed(1)} ms ` +
        `(${String(records.notes.length)} notes, ${String(noteChars)} characters, ` +
        `${String(records.repoTags.length)} taggings, ${String(records.links.length)} links)`,
    );

    const built = buildRepoViews(repos, data, { forkTags: true });
    expect(built).toHaveLength(COUNT);
    expect(built.filter((view) => view.originalId !== null)).toHaveLength(FORK_COUNT);
    expect(built.some((view) => view.inheritedTags.length > 0)).toBe(true);
    expect((index + views) / SLOWDOWN).toBeLessThan(USER_DATA_READ_INTERVAL_MS / 2);
  });
});
