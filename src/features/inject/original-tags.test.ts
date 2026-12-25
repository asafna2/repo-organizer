// D63: the original's tags of an own fork on github.com (original-tags.ts), in the cases that
// give the answers nothing to draw: a fork whose original has no tags, and one that has all of
// them itself, get no entry; a fork with no own tags listed gets every tag of the original.
import { describe, expect, it } from 'vitest';
import { createRepoTagStore } from '@/features/tags/repo-tag-store';
import { createTagStore } from '@/features/tags/tag-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus } from '@/shared/db/types';
import type { TagChip } from '@/shared/messaging/protocol-inject';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { testStoreDeps } from '../../../tests/support/user-data';
import { inheritedTagsOf } from './original-tags';

const getDb = setupTestDb();

const ORIGINAL = 'example-org/tool';
const FORK_ROW = storedRepo(31, {
  fullName: 'example-user/tool',
  isFork: true,
  sources: { starred: false, owned: true },
  starredAt: null,
});
const STATUS: ForkStatus = {
  repoId: 31,
  fullName: 'example-user/tool',
  parentFullName: ORIGINAL,
  parentKey: ORIGINAL,
  state: 'behind',
  aheadBy: 0,
  behindBy: 2,
  checkedAt: '2026-12-25T09:00:00.000Z',
};
const ASKED = [{ repoId: 31, row: FORK_ROW }];

/** The original (30, starred) with `names`, and the viewer's fork of it (31). */
async function seed(db: RepoOrganizerDb, names: readonly string[]): Promise<void> {
  await db.repos.bulkPut([
    storedRepo(30, { fullName: ORIGINAL, ownerLogin: 'example-org' }),
    FORK_ROW,
  ]);
  await db.forkStatus.put(STATUS);
  const deps = testStoreDeps(db, 't30');
  const tags = createTagStore(db, deps);
  const repoTags = createRepoTagStore(db, deps);
  await names.reduce(async (before, name) => {
    await before;
    const made = await tags.ensure(name);
    await repoTags.add(30, made.success ? made.data.id : '');
  }, Promise.resolve());
}

/** Every stored tag, as the chips of the answers. */
async function chips(db: RepoOrganizerDb): Promise<readonly TagChip[]> {
  const rows = await db.tags.toArray();
  return rows.map((row) => ({ id: row.id, name: row.name, color: row.color }));
}

describe('inheritedTagsOf (D63)', () => {
  it('gives a fork with no own tags listed every tag of its original', async () => {
    const db = getDb();
    await seed(db, ['drawing', 'react']);

    const inherited = await inheritedTagsOf(db, ASKED, new Map());

    expect(inherited.get(31)?.from).toBe(ORIGINAL);
    expect(inherited.get(31)?.tags.map((tag) => tag.name)).toEqual(['drawing', 'react']);
  });

  it('gives no entry to a fork whose original has no tags', async () => {
    const db = getDb();
    await seed(db, []);

    expect((await inheritedTagsOf(db, ASKED, new Map([[31, []]]))).has(31)).toBe(false);
  });

  it('gives no entry to a fork that has every tag of its original itself', async () => {
    const db = getDb();
    await seed(db, ['react']);

    const inherited = await inheritedTagsOf(db, ASKED, new Map([[31, await chips(db)]]));

    expect(inherited.has(31)).toBe(false);
  });
});
