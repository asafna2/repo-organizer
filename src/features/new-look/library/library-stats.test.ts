import { describe, expect, it, vi } from 'vitest';
import { sampleRepo } from '../../../../tests/fixtures/repos';
import { tag, tagging } from '../../../../tests/support/sync-data';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import type { Repo } from '@/shared/db/types';
import {
  joinedAt,
  libraryBase,
  libraryStats,
  statsAt,
  WEEK_MS,
  WEEKS_SHOWN,
} from './library-stats';

const NOW = Date.parse('2026-12-25T12:00:00.000Z');
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const DAY = 24 * 60 * 60 * 1000;

function starred(id: number, msAgo: number | null, extra: Partial<Repo> = {}): Repo {
  return sampleRepo({
    id,
    nodeId: `R_${String(id)}`,
    fullName: `owner/repo-${String(id)}`,
    starredAt: msAgo === null ? null : iso(msAgo),
    sources: { starred: msAgo !== null, owned: false },
    ...extra,
  });
}

function views(repos: readonly Repo[], tagged: readonly number[] = []) {
  const data = indexUserData({
    tags: [tag('t1', 'tools')],
    repoTags: tagged.map((id) => tagging(id, 't1')),
  });
  return buildRepoViews(repos, data);
}

describe('libraryStats', () => {
  it('counts the repositories that joined in each of the last 12 weeks, the newest last', () => {
    const repos = [
      starred(1, DAY),
      starred(2, 2 * DAY),
      starred(3, WEEK_MS + DAY),
      starred(4, 11 * WEEK_MS + DAY),
    ];
    const stats = libraryStats(views(repos), NOW, true);
    expect(stats.weeks).toHaveLength(WEEKS_SHOWN);
    expect(stats.weeks?.at(-1)).toBe(2);
    expect(stats.weeks?.at(-2)).toBe(1);
    expect(stats.weeks?.[0]).toBe(1);
    expect(stats.totalWeek).toBe(2);
    expect(stats.total).toBe(4);
  });

  it('leaves the weekly numbers out when no stored date says when a repository joined', () => {
    const own = sampleRepo({
      id: 5,
      nodeId: 'R_5',
      starredAt: null,
      sources: { starred: false, owned: false },
    });
    const stats = libraryStats(views([own]), NOW, true);
    expect(stats.weeks).toBeNull();
    expect(stats.totalWeek).toBeNull();
    expect(stats.unsortedWeek).toBeNull();
  });

  it('dates an own repository from its creation and takes the earliest of the dates', () => {
    const own = sampleRepo({
      id: 6,
      nodeId: 'R_6',
      starredAt: iso(DAY),
      createdAt: iso(30 * DAY),
      sources: { starred: true, owned: true },
    });
    const [view] = views([own]);
    expect(view === undefined ? null : joinedAt(view)).toBe(NOW - 30 * DAY);
  });

  it('counts the tagged repositories and their share, rounded', () => {
    const repos = [starred(1, DAY), starred(2, DAY), starred(3, DAY)];
    const stats = libraryStats(views(repos, [1]), NOW, true);
    expect(stats.tagged).toBe(1);
    expect(stats.taggedPercent).toBe(33);
    expect(libraryStats([], NOW, true).taggedPercent).toBe(0);
  });

  it('counts the unsorted ones and those that joined this week, once the user data is read', () => {
    const repos = [starred(1, DAY), starred(2, 3 * WEEK_MS), starred(3, DAY)];
    const stats = libraryStats(views(repos, [3]), NOW, true);
    expect(stats.unsorted).toBe(2);
    expect(stats.unsortedWeek).toBe(1);
    const unknown = libraryStats(views(repos), NOW, false);
    expect(unknown.unsorted).toBeNull();
    expect(unknown.unsortedWeek).toBeNull();
  });

  // Review V: the page's clock steps every 30 seconds. With 10,000 repositories a count that read
  // every date again took the head over 100 ms each time, so the dates are read once per view.
  it('counts again at the next step of the clock without reading a date again', () => {
    const repos = [starred(1, DAY), starred(2, WEEK_MS - 10_000), starred(3, 3 * WEEK_MS)];
    const base = libraryBase(views(repos));
    const parse = vi.spyOn(Date, 'parse');

    const later = statsAt(base, NOW + 30_000, true);

    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(later).toEqual(libraryStats(views(repos), NOW + 30_000, true));
    expect(later.totalWeek).toBe(1);
  });

  it('ignores dates in the future and dates it cannot read', () => {
    const repos = [starred(1, -DAY), starred(2, null, { starredAt: 'not a date' })];
    const stats = libraryStats(views(repos), NOW, true);
    expect(stats.weeks?.every((count) => count === 0)).toBe(true);
    expect(stats.totalWeek).toBe(0);
  });
});
