import { describe, expect, it } from 'vitest';
import { deepFreeze, storedRepo } from '../../../tests/fixtures/corpus';
import { followUpFixture } from '../../../tests/fixtures/follow-ups';
import { DEFAULT_FILTERS, applyFilters, type RepoFilters } from './filters';
import { DUE_FILTERS, dueCounts } from './due-filter';
import { DEFAULT_QUERY, parseHash, formatHash, type RepoQuery } from './query-state';
import { buildRepoViews, indexUserData } from './repo-view';
import { queryRepos } from './search';
import { defaultDirection } from './sort';

const NEW_YORK = 'America/New_York';
// Noon on Tuesday, November 3, 2026 in New York (EST).
const NOW = Date.parse('2026-11-03T17:00:00.000Z');
const CONTEXT = { now: NOW, timeZone: NEW_YORK };
const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();
const HOUR = 3_600_000;
const fires = (repoId: number, offsetMs: number) =>
  followUpFixture(repoId, { dueAt: iso(offsetMs), nextFireAt: iso(offsetMs) });

// 1 overdue, 2 later today, 3 in 3 days, 4 in 30 days, 5 snoozed from overdue to tomorrow,
// 6 done, 7 deleted, 8 without a follow-up.
const followUps = deepFreeze([
  fires(1, -2 * HOUR),
  fires(2, 3 * HOUR),
  fires(3, 72 * HOUR),
  fires(4, 30 * 24 * HOUR),
  followUpFixture(5, {
    dueAt: iso(-HOUR),
    snoozedUntil: iso(24 * HOUR),
    nextFireAt: iso(24 * HOUR),
  }),
  followUpFixture(6, { dueAt: iso(-HOUR), status: 'done', nextFireAt: null }),
  followUpFixture(7, { dueAt: iso(-HOUR), nextFireAt: null, reason: null, deletedAt: iso(0) }),
]);

const views = buildRepoViews(
  [1, 2, 3, 4, 5, 6, 7, 8].map((id) => storedRepo(id)),
  indexUserData({ followUps }),
);

const ids = (list: readonly { readonly id: number }[]) => list.map((view) => view.id);
const withDue = (due: RepoFilters['due']): RepoFilters => ({ ...DEFAULT_FILTERS, due });

describe('RepoView: the open follow-up (T5.07)', () => {
  it('joins the open follow-up and its fire time; done and deleted ones do not join', () => {
    const byId = new Map(views.map((view) => [view.id, view]));

    expect(byId.get(1)?.followUp).toEqual(followUps[0]);
    expect(byId.get(1)?.followUpAt).toBe(NOW - 2 * HOUR);
    expect(byId.get(5)?.followUpAt).toBe(NOW + 24 * HOUR);
    expect([6, 7, 8].map((id) => byId.get(id)?.followUp ?? null)).toEqual([null, null, null]);
    expect(byId.get(6)?.followUpAt).toBeNull();
  });
});

describe('the due filter (FR-09 overdue, PRD 3.6 groups)', () => {
  it('keeps the overdue items: their time has come', () => {
    expect(ids(applyFilters(views, withDue('overdue'), CONTEXT))).toEqual([1]);
  });

  it('keeps today, the next 7 days or later, by the fire time (a snooze moves the item)', () => {
    expect(ids(applyFilters(views, withDue('today'), CONTEXT))).toEqual([2]);
    expect(ids(applyFilters(views, withDue('week'), CONTEXT))).toEqual([3, 5]);
    expect(ids(applyFilters(views, withDue('later'), CONTEXT))).toEqual([4]);
  });

  it('keeps every item with a follow-up, or every item without one', () => {
    expect(ids(applyFilters(views, withDue('scheduled'), CONTEXT))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(applyFilters(views, withDue('none'), CONTEXT))).toEqual([6, 7, 8]);
    expect(applyFilters(views, DEFAULT_FILTERS)).toHaveLength(8);
    expect(DUE_FILTERS).toEqual(['any', 'scheduled', 'overdue', 'today', 'week', 'later', 'none']);
  });

  it('counts each group for the sidebar', () => {
    expect(dueCounts(views, CONTEXT)).toEqual({
      scheduled: 5,
      overdue: 1,
      today: 1,
      week: 2,
      later: 1,
    });
  });
});

describe('the follow-up date sort (FR-09)', () => {
  it('sorts by the fire time, soonest first by default, without a date last', () => {
    const query: RepoQuery = { ...DEFAULT_QUERY, sort: { key: 'due', direction: 'asc' } };

    expect(defaultDirection('due')).toBe('asc');
    expect(ids(queryRepos(views, query, CONTEXT))).toEqual([1, 2, 5, 3, 4, 6, 7, 8]);
  });

  it('keeps items without a date last when the order is reversed', () => {
    const query: RepoQuery = { ...DEFAULT_QUERY, sort: { key: 'due', direction: 'desc' } };

    expect(ids(queryRepos(views, query, CONTEXT))).toEqual([4, 3, 5, 2, 1, 6, 7, 8]);
  });

  it('filters overdue items in a query', () => {
    const query: RepoQuery = { ...DEFAULT_QUERY, filters: withDue('overdue') };

    expect(ids(queryRepos(views, query, CONTEXT))).toEqual([1]);
  });
});

describe('the hash (Phase 5 parameters after the Phase 4 ones)', () => {
  it('writes the due filter last and the due sort without its default direction', () => {
    const query: RepoQuery = {
      ...DEFAULT_QUERY,
      filters: { ...DEFAULT_FILTERS, notInList: true, due: 'overdue' },
      sort: { key: 'due', direction: 'asc' },
    };

    expect(formatHash('/', query)).toBe('#/?sort=due&nolist=1&due=overdue');
    expect(parseHash('#/?sort=due&nolist=1&due=overdue').query).toEqual(query);
  });

  it('falls back to any for an unknown due value', () => {
    expect(parseHash('#/due?due=yesterday').query.filters.due).toBe('any');
    expect(parseHash('#/due?due=week').query.filters.due).toBe('week');
  });
});
