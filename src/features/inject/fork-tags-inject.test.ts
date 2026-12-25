// D63 (the user's request of 2026-12-25): on github.com an own fork shows its original's tags
// after its own, as in the dashboard (fork-links.ts): the badges of the viewer's tabs and the
// panel's details carry them with the original's name, the tags the fork has itself left out.
// The closed head gets only those it draws, in the places its own folders and tags leave, and
// "+N" counts the rest. One level only. The original's page names the viewer's fork, for its
// link, within the tab's budget of names (security review R5-M1). With the setting `forkTags`
// off, which the background reads per request, no answer carries the original's tags; the
// fork's name stays.
import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { SETTINGS_KEY } from '@/features/settings/settings-schema';
import { createSettingsStore } from '@/features/settings/settings-store';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus } from '@/shared/db/types';
import type { AnnotationDetail, AnnotationSummary } from '@/shared/messaging/protocol-inject';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { ask, githubSender } from '../../../tests/support/inject';
import { NOTHING_DRAWN, askState, stateRouter } from '../../../tests/support/library-state';
import { saved } from '../../../tests/support/sync-data';
import { loadLibraryState } from './library-state';
import { testStoreDeps } from '../../../tests/support/user-data';

const getDb = setupTestDb();

const ORIGINAL = 'example-org/tool';
const FORK = 'example-user/tool';
const BEHIND = { state: 'behind', aheadBy: 0, behindBy: 12 } as const;
const REPOS_TAB = '/example-user?tab=repositories';

function statusOf(repoId: number, fullName: string, parent: string): ForkStatus {
  return {
    repoId,
    fullName,
    parentFullName: parent,
    parentKey: parent.toLowerCase(),
    ...BEHIND,
    checkedAt: '2026-12-25T09:00:00.000Z',
  };
}

/** Tags `names` on repository `repoId`, through the stores. */
async function tag(db: RepoOrganizerDb, repoId: number, names: readonly string[]): Promise<void> {
  const deps = testStoreDeps(db, `t${String(repoId)}`);
  const tags = createTagStore(db, deps);
  const repoTags = createRepoTagStore(db, deps);
  await names.reduce(async (before, name) => {
    await before;
    const made = await tags.ensure(name);
    await repoTags.add(repoId, made.success ? made.data.id : '');
  }, Promise.resolve());
}

/**
 * The original (30, starred) with drawing, react, ui and zeta, and the viewer's fork of it (31)
 * with react and trials, behind by 12. GitHub spells the parent in another case.
 */
async function seedFork(db: RepoOrganizerDb): Promise<void> {
  await db.repos.bulkPut([
    storedRepo(30, { fullName: ORIGINAL, ownerLogin: 'example-org' }),
    storedRepo(31, {
      fullName: FORK,
      isFork: true,
      sources: { starred: false, owned: true },
      starredAt: null,
    }),
  ]);
  await db.forkStatus.put(statusOf(31, FORK, 'Example-Org/Tool'));
  await tag(db, 30, ['drawing', 'react', 'ui', 'zeta']);
  await tag(db, 31, ['react', 'trials']);
}

function chip(name: string) {
  return { id: expect.any(String) as unknown, name, color: null };
}

const INHERITED = { from: ORIGINAL, tags: [chip('drawing'), chip('ui'), chip('zeta')] };

async function badges(db: RepoOrganizerDb): Promise<readonly AnnotationSummary[]> {
  const answer = await ask(stateRouter(db), githubSender(REPOS_TAB, 1), 'annotations/byFullNames', {
    fullNames: [FORK, ORIGINAL],
  });
  return (answer as { data: { items: readonly AnnotationSummary[] } }).data.items;
}

/** The panel's details of `payload.fullName`, asked from its own page. */
async function detailOf(
  db: RepoOrganizerDb,
  type: 'annotations/get' | 'annotations/update',
  payload: { readonly fullName: string; readonly addTagId?: string | undefined },
) {
  const page = githubSender(`/${payload.fullName}`, 1);
  const answer = await ask(stateRouter(db), page, type, payload);
  return (answer as { data: { annotation: AnnotationDetail } }).data.annotation;
}

describe('the original tags of an own fork on github.com (D63)', () => {
  it('gives the badges of the repositories tab the original tags after the fork own', async () => {
    const db = getDb();
    await seedFork(db);

    const [fork, original] = await badges(db);

    expect(fork?.tags).toEqual([chip('react'), chip('trials')]);
    expect(fork?.inherited).toEqual(INHERITED);
    expect(original?.fullName).toBe(ORIGINAL);
    expect(original !== undefined && 'inherited' in original).toBe(false);
  });

  it('gives the panel details of the fork the original tags, and a tag added there is its own', async () => {
    const db = getDb();
    await seedFork(db);

    const detail = await detailOf(db, 'annotations/get', { fullName: FORK });
    expect(detail.inherited).toEqual(INHERITED);

    const ui = detail.inherited?.tags.find((found) => found.name === 'ui');
    const updated = await detailOf(db, 'annotations/update', { fullName: FORK, addTagId: ui?.id });
    expect(updated.tags).toEqual([chip('react'), chip('trials'), chip('ui')]);
    expect(updated.inherited).toEqual({ from: ORIGINAL, tags: [chip('drawing'), chip('zeta')] });
  });

  it('gives the head of the fork the original tags in the places its own items leave', async () => {
    const db = getDb();
    await seedFork(db);
    await db.folders.put(folderFixture('folder-m', { name: 'Mine' }));
    await db.folderItems.put(folderItemFixture('folder-m', 31));

    const answer = await askState(db, FORK);

    expect(answer).toEqual({
      success: true,
      data: {
        inLibrary: true,
        fork: BEHIND,
        upstreamFork: null,
        summary: {
          items: [
            { kind: 'folder', id: 'folder-m', name: 'Mine' },
            { kind: 'tag', ...chip('react') },
            { kind: 'tag', ...chip('trials') },
          ],
          moreCount: 2,
          ...NOTHING_DRAWN,
          inherited: { from: ORIGINAL, tags: [chip('drawing')] },
        },
      },
    });
  });

  it('names the fork on the original page, within the budget of names', async () => {
    const db = getDb();
    await seedFork(db);
    await db.repos.bulkPut(
      Array.from({ length: 5 }, (_, index) =>
        storedRepo(20 + index, { fullName: `example-org/repo-${String(index)}` }),
      ),
    );
    const on = stateRouter(db);

    const named = (await askState(db, ORIGINAL, { on })) as { data: Record<string, unknown> };
    expect(named.data['upstreamFork']).toEqual({ ...BEHIND, fullName: FORK });
    expect(named.data['summary']).toEqual(
      expect.not.objectContaining({ inherited: expect.anything() as unknown }),
    );

    await Promise.all(
      [0, 1, 2, 3, 4].map((index) =>
        askState(db, `example-org/repo-${String(index)}`, { tabId: 2, on }),
      ),
    );
    const late = (await askState(db, ORIGINAL, { tabId: 2, on })) as {
      data: Record<string, unknown>;
    };
    expect(late.data['upstreamFork']).toEqual(BEHIND);
    expect(late.data['summary']).toBeNull();
  });

  it('names the fork on the page of an original outside the library, which gives it no tags', async () => {
    const db = getDb();
    await seedFork(db);
    await db.repos.put(
      storedRepo(30, { fullName: ORIGINAL, status: 'gone', goneAt: '2026-12-01T00:00:00Z' }),
    );

    expect(await askState(db, ORIGINAL)).toEqual({
      success: true,
      data: {
        inLibrary: false,
        fork: null,
        upstreamFork: { ...BEHIND, fullName: FORK },
        summary: null,
      },
    });
    const [fork] = await badges(db);
    expect(fork !== undefined && 'inherited' in fork).toBe(false);
    expect('inherited' in (await detailOf(db, 'annotations/get', { fullName: FORK }))).toBe(false);
    const state = (await askState(db, FORK)) as { data: { summary: object } };
    expect('inherited' in state.data.summary).toBe(false);
  });

  it('takes an original only while the library has it: unstarred no, saved yes', async () => {
    const db = getDb();
    await seedFork(db);
    await db.repos.put(
      storedRepo(30, {
        fullName: ORIGINAL,
        ownerLogin: 'example-org',
        sources: { starred: false, owned: false },
        starredAt: null,
      }),
    );

    expect('inherited' in (await detailOf(db, 'annotations/get', { fullName: FORK }))).toBe(false);
    await db.savedRepos.put({ ...saved(30, ORIGINAL), fullName: ORIGINAL });
    expect((await detailOf(db, 'annotations/get', { fullName: FORK })).inherited).toEqual(
      INHERITED,
    );
  });

  it('carries no original tags with the setting off, read per request, and keeps the fork name', async () => {
    const db = getDb();
    await seedFork(db);
    const settings = createSettingsStore();
    await settings.save({ forkTags: false });

    const [fork] = await badges(db);
    expect(fork !== undefined && 'inherited' in fork).toBe(false);
    expect('inherited' in (await detailOf(db, 'annotations/get', { fullName: FORK }))).toBe(false);
    const state = (await askState(db, FORK)) as { data: { summary: object } };
    expect('inherited' in state.data.summary).toBe(false);
    const upstream = (await askState(db, ORIGINAL)) as { data: { upstreamFork: unknown } };
    expect(upstream.data.upstreamFork).toEqual({ ...BEHIND, fullName: FORK });

    await settings.save({ forkTags: true });
    const [again] = await badges(db);
    expect(again?.inherited).toEqual(INHERITED);
  });

  it('spends a name of the budget on the page of an original outside the library', async () => {
    const db = getDb();
    await seedFork(db);
    await db.repos.bulkPut([
      storedRepo(30, { fullName: ORIGINAL, status: 'gone', goneAt: '2026-12-01T00:00:00Z' }),
      ...Array.from({ length: 5 }, (_, index) =>
        storedRepo(20 + index, { fullName: `example-org/repo-${String(index)}` }),
      ),
    ]);
    const on = stateRouter(db);

    await Promise.all(
      [0, 1, 2, 3, 4].map((index) =>
        askState(db, `example-org/repo-${String(index)}`, { tabId: 2, on }),
      ),
    );
    const late = (await askState(db, ORIGINAL, { tabId: 2, on })) as {
      data: Record<string, unknown>;
    };

    expect(late.data).toEqual({
      inLibrary: false,
      fork: null,
      upstreamFork: BEHIND,
      summary: null,
    });
  });

  it('sends no fork name of another shape, and spends no name of the budget on it', async () => {
    const db = getDb();
    await seedFork(db);
    await db.repos.bulkPut([
      storedRepo(30, { fullName: ORIGINAL, status: 'gone', goneAt: '2026-12-01T00:00:00Z' }),
      storedRepo(31, {
        fullName: 'example-user/..',
        isFork: true,
        sources: { starred: false, owned: true },
        starredAt: null,
      }),
    ]);
    const mayName = vi.fn(() => true);

    const state = await loadLibraryState(db, ORIGINAL, { mayName, forkTags: true });

    expect(state.upstreamFork).toEqual(BEHIND);
    expect(mayName).not.toHaveBeenCalled();
  });

  it('carries no original tags when the settings cannot be read, and does when unset', async () => {
    const db = getDb();
    await seedFork(db);
    // The promise form of storage.get, which the stores use.
    const local = fakeBrowser.storage.local as unknown as {
      get: (keys?: unknown) => Promise<Record<string, unknown>>;
    };
    const read = local.get.bind(local);
    const get = vi
      .spyOn(local, 'get')
      .mockImplementation((keys) =>
        keys === SETTINGS_KEY ? Promise.reject(new Error('broken')) : read(keys),
      );

    expect('inherited' in (await detailOf(db, 'annotations/get', { fullName: FORK }))).toBe(false);
    get.mockRestore();
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { theme: 'dark' } });
    expect((await detailOf(db, 'annotations/get', { fullName: FORK })).inherited).toEqual(
      INHERITED,
    );
  });

  it('passes on the original own tags only, one level', async () => {
    const db = getDb();
    await seedFork(db);
    await db.repos.put(
      storedRepo(32, {
        fullName: 'example-user/tool-2',
        isFork: true,
        sources: { starred: false, owned: true },
        starredAt: null,
      }),
    );
    await db.forkStatus.put(statusOf(32, 'example-user/tool-2', FORK));

    const detail = await detailOf(db, 'annotations/get', { fullName: 'example-user/tool-2' });

    expect(detail.tags).toEqual([]);
    expect(detail.inherited).toEqual({ from: FORK, tags: [chip('react'), chip('trials')] });
  });

  it('gives none to a fork without a parent, without its original stored, or of itself', async () => {
    const db = getDb();
    await seedFork(db);
    const fork = (id: number, fullName: string) =>
      storedRepo(id, {
        fullName,
        isFork: true,
        sources: { starred: false, owned: true },
        starredAt: null,
      });
    await db.repos.bulkPut([
      fork(33, 'example-user/no-parent'),
      fork(34, 'example-user/lost'),
      fork(35, 'example-user/self'),
    ]);
    await db.forkStatus.bulkPut([
      {
        ...statusOf(33, 'example-user/no-parent', ORIGINAL),
        parentFullName: null,
        parentKey: null,
      },
      statusOf(34, 'example-user/lost', 'example-org/not-stored'),
      statusOf(35, 'example-user/self', 'example-user/self'),
    ]);
    await tag(db, 35, ['self-tag']);
    const fullNames = ['example-user/no-parent', 'example-user/lost', 'example-user/self'];

    const answer = await ask(
      stateRouter(db),
      githubSender(REPOS_TAB, 1),
      'annotations/byFullNames',
      {
        fullNames,
      },
    );
    const { items } = (answer as { data: { items: readonly AnnotationSummary[] } }).data;

    expect(items.map((item) => item.fullName)).toEqual(fullNames);
    expect(items.filter((item) => 'inherited' in item)).toEqual([]);
    const alone = await detailOf(db, 'annotations/get', { fullName: 'example-user/no-parent' });
    expect(alone.inherited).toBeUndefined();
  });
});
