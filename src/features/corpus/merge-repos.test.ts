import { describe, expect, it } from 'vitest';
import { deepFreeze, repoFields, storedRepo } from '../../../tests/fixtures/corpus';
import { sampleRepo } from '../../../tests/fixtures/repos';
import type { Repo } from '@/shared/db/types';
import { dedupeById, fromOwned, fromStarred, mergeRepos, type IncomingRepo } from './merge-repos';

const STARRED_AT = '2026-11-01T10:00:00Z';

function byId(records: readonly Repo[]): ReadonlyMap<number, Repo> {
  return new Map(records.map((record) => [record.id, record]));
}

function starredItem(id: number, starredAt = STARRED_AT): IncomingRepo {
  return {
    fields: repoFields({ id, fullName: `example-user/repo-${String(id)}` }),
    starredAt,
  };
}

describe('mergeRepos: new repositories', () => {
  it('creates a starred record with its starred_at, sources and the run that saw it', () => {
    const [record] = mergeRepos(new Map(), [starredItem(7)], { source: 'starred', runId: 'run-a' });

    expect(record).toEqual({
      ...repoFields({ id: 7, fullName: 'example-user/repo-7' }),
      starredAt: STARRED_AT,
      sources: { starred: true, owned: false },
      seen: { starredRunId: 'run-a', ownedRunId: null },
      status: 'active',
      goneAt: null,
    });
  });

  it('creates an owned record without a starred_at', () => {
    const owned = fromOwned([repoFields({ id: 8 })]);

    const [record] = mergeRepos(new Map(), owned, { source: 'owned', runId: 'run-b' });

    expect(record).toMatchObject({
      id: 8,
      starredAt: null,
      sources: { starred: false, owned: true },
      seen: { starredRunId: null, ownedRunId: 'run-b' },
      status: 'active',
    });
  });

  it('maps API items from the starred and owned lists to incoming repositories', () => {
    const fields = repoFields({ id: 9 });

    expect(fromStarred([{ starredAt: STARRED_AT, repo: fields }])).toEqual([
      { fields, starredAt: STARRED_AT },
    ]);
    expect(fromOwned([fields])).toEqual([{ fields, starredAt: null }]);
  });
});

describe('mergeRepos: dedupe by id', () => {
  it('returns one record per id when a page repeats a repository; the first one wins', () => {
    const first = starredItem(5, '2026-11-01T10:00:00Z');
    const repeat = { ...starredItem(5, '2026-10-01T10:00:00Z'), fields: repoFields({ id: 5 }) };

    const merged = mergeRepos(new Map(), [first, starredItem(6), repeat], {
      source: 'starred',
      runId: 'run-a',
    });

    expect(merged.map((record) => record.id)).toEqual([5, 6]);
    expect(merged[0]?.starredAt).toBe('2026-11-01T10:00:00Z');
    expect(merged[0]?.fullName).toBe('example-user/repo-5');
  });

  it('dedupeById keeps the first item of each id in order', () => {
    const items = [starredItem(3), starredItem(1), starredItem(3, '2020-01-01T00:00:00Z')];

    expect(dedupeById(items).map((item) => [item.fields.id, item.starredAt])).toEqual([
      [3, STARRED_AT],
      [1, STARRED_AT],
    ]);
  });

  it('merges a repository that is both starred and owned into one record', () => {
    const starred = mergeRepos(new Map(), [starredItem(4)], { source: 'starred', runId: 'run-s' });
    const owned = fromOwned([repoFields({ id: 4, fullName: 'example-user/repo-4' })]);

    const [record] = mergeRepos(byId(starred), owned, { source: 'owned', runId: 'run-o' });

    expect(record).toMatchObject({
      id: 4,
      starredAt: STARRED_AT,
      sources: { starred: true, owned: true },
      seen: { starredRunId: 'run-s', ownedRunId: 'run-o' },
    });
  });

  it('keeps the owned source when a starred page comes after the owned one', () => {
    const owned = storedRepo(4, {
      starredAt: null,
      sources: { starred: false, owned: true },
      seen: { starredRunId: null, ownedRunId: 'run-o' },
    });

    const [record] = mergeRepos(byId([owned]), [starredItem(4)], {
      source: 'starred',
      runId: 'run-s',
    });

    expect(record?.sources).toEqual({ starred: true, owned: true });
    expect(record?.seen).toEqual({ starredRunId: 'run-s', ownedRunId: 'run-o' });
    expect(record?.starredAt).toBe(STARRED_AT);
  });
});

describe('mergeRepos: renames and GitHub fields', () => {
  it('keeps the id and the sources and updates the name, owner and URL of a renamed repo', () => {
    const stored = storedRepo(11, {
      fullName: 'example-user/old-name',
      htmlUrl: 'https://github.com/example-user/old-name',
      starredAt: '2026-01-01T00:00:00Z',
      sources: { starred: true, owned: false },
      seen: { starredRunId: 'run-old', ownedRunId: null },
    });
    const renamed = repoFields({
      id: 11,
      fullName: 'example-org/new-name',
      ownerLogin: 'example-org',
      htmlUrl: 'https://github.com/example-org/new-name',
    });

    const [record] = mergeRepos(byId([stored]), fromOwned([renamed]), {
      source: 'owned',
      runId: 'run-new',
    });

    expect(record).toMatchObject({
      id: 11,
      fullName: 'example-org/new-name',
      ownerLogin: 'example-org',
      htmlUrl: 'https://github.com/example-org/new-name',
      starredAt: '2026-01-01T00:00:00Z',
      sources: { starred: true, owned: true },
      seen: { starredRunId: 'run-old', ownedRunId: 'run-new' },
    });
  });

  it('matches by id, never by name: a new repo that took an old name is its own record', () => {
    const renamedAway = storedRepo(21, { fullName: 'example-user/shared-name' });
    const newcomer = {
      ...starredItem(22),
      fields: repoFields({ id: 22, fullName: 'example-user/shared-name' }),
    };

    const merged = mergeRepos(byId([renamedAway]), [newcomer], {
      source: 'starred',
      runId: 'run-a',
    });

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: 22, fullName: 'example-user/shared-name' });
  });

  it('replaces every GitHub field with the new values', () => {
    const stored = storedRepo(31, { description: 'old', topics: ['a'], stargazersCount: 1 });
    const fresh = repoFields({
      id: 31,
      fullName: 'example-user/repo-31',
      description: null,
      topics: [],
      stargazersCount: 900,
      isArchived: true,
      language: null,
      pushedAt: null,
    });

    const [record] = mergeRepos(byId([stored]), [{ fields: fresh, starredAt: STARRED_AT }], {
      source: 'starred',
      runId: 'run-a',
    });

    expect(record).toMatchObject({ ...fresh, starredAt: STARRED_AT });
  });

  it('brings a gone repository back to active when a list shows it again', () => {
    const gone = storedRepo(41, {
      status: 'gone',
      goneAt: '2026-10-01T00:00:00Z',
      starredAt: null,
      sources: { starred: false, owned: false },
    });

    const [record] = mergeRepos(byId([gone]), [starredItem(41)], {
      source: 'starred',
      runId: 'run-a',
    });

    expect(record).toMatchObject({ status: 'active', goneAt: null, starredAt: STARRED_AT });
    expect(record?.sources.starred).toBe(true);
  });

  it('returns only the incoming repositories, not every stored one', () => {
    const stored = [storedRepo(51), storedRepo(52)];

    const merged = mergeRepos(byId(stored), [starredItem(52)], {
      source: 'starred',
      runId: 'run-a',
    });

    expect(merged.map((record) => record.id)).toEqual([52]);
  });

  it('keeps the stored starred_at when a starred item comes without one', () => {
    const stored = storedRepo(53, { starredAt: '2026-02-02T00:00:00Z' });

    const [record] = mergeRepos(byId([stored]), [{ ...starredItem(53), starredAt: null }], {
      source: 'starred',
      runId: 'run-a',
    });

    expect(record?.starredAt).toBe('2026-02-02T00:00:00Z');
  });

  it('keeps the stored node id when the other list sends none (review L5)', () => {
    const stored = storedRepo(54);
    const incoming = { fields: repoFields({ id: 54, nodeId: null }), starredAt: null };

    const [record] = mergeRepos(byId([stored]), [incoming], { source: 'owned', runId: 'run-a' });

    expect(record?.nodeId).toBe('R_example_54');
  });
});

describe('mergeRepos: immutability (ER-3)', () => {
  it('never mutates deeply frozen inputs', () => {
    const stored = [sampleRepo(), storedRepo(61, { sources: { starred: false, owned: true } })];
    const incoming = [starredItem(1001), starredItem(61), starredItem(62)];
    const snapshot = structuredClone({ stored, incoming });
    const existing = byId(deepFreeze(stored));
    deepFreeze(incoming);

    const merged = mergeRepos(existing, incoming, { source: 'starred', runId: 'run-f' });

    expect(merged).toHaveLength(3);
    expect({ stored, incoming }).toEqual(snapshot);
    expect([...existing.values()]).toEqual(snapshot.stored);
    expect(merged[0]).not.toBe(stored[0]);
  });

  it('returns new source and seen objects instead of changing the stored ones', () => {
    const stored = deepFreeze(storedRepo(71));

    const [record] = mergeRepos(byId([stored]), fromOwned([repoFields({ id: 71 })]), {
      source: 'owned',
      runId: 'run-g',
    });

    expect(record?.sources).not.toBe(stored.sources);
    expect(record?.seen).not.toBe(stored.seen);
    expect(stored.sources).toEqual({ starred: true, owned: false });
  });
});
