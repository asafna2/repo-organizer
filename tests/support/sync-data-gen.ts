import type { SyncData } from '../../src/features/gist-sync/sync-data';
import type { SyncMeta } from '../../src/shared/db/types';
import {
  at,
  batch,
  data,
  folder,
  followUp,
  item,
  link,
  note,
  saved,
  tag,
  tagging,
} from './sync-data';

// A seeded generator of small sync states for the property tests of the merge (T8.04): few ids,
// names, URLs, stamps and devices, so states from two "devices" collide often (same keys, same
// names, tied stamps, tombstones against updates, moves that make cycles). No fast-check: the
// project adds no dependency for it; mulberry32 gives a reproducible stream per seed.

export interface Random {
  readonly next: () => number;
  readonly int: (max: number) => number;
  readonly pick: <T>(items: readonly T[]) => T;
  readonly chance: (p: number) => boolean;
}

export function seeded(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max: number) => Math.floor(next() * max);
  return {
    next,
    int,
    pick: <T>(items: readonly T[]): T => {
      const value = items[int(items.length)];
      if (value === undefined) {
        throw new Error('Nothing to pick from.');
      }
      return value;
    },
    chance: (p) => next() < p,
  };
}

const DEVICES = ['device-a', 'device-b', 'device-c'];
const TAG_IDS = ['t1', 't2', 't3', 't4'];
const TAG_NAMES = ['React', 'react', 'Tools', 'CLI'];
const REPOS = [1, 2, 3];
const FOLDER_IDS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'];
const FOLDER_NAMES = ['Work', 'work', 'Play', 'Later'];
const LINK_IDS = ['l1', 'l2', 'l3', 'l4'];
const URLS = ['https://example.com/a', 'https://example.com/b'];

function stamp(random: Random): SyncMeta {
  const updatedAt = at(random.int(6));
  const deleted = random.chance(0.25);
  return { updatedAt, deletedAt: deleted ? updatedAt : null, deviceId: random.pick(DEVICES) };
}

function some<T>(random: Random, items: readonly T[], p: number): readonly T[] {
  return items.filter(() => random.chance(p));
}

function folders(random: Random) {
  return some(random, FOLDER_IDS, 0.7).map((id) => {
    const parent = random.chance(0.5) ? random.pick(FOLDER_IDS) : null;
    const mapped = random.chance(0.15)
      ? { githubList: { listId: `L_${id}`, name: 'List', isPrivate: true, lastPushedAt: null } }
      : {};
    return folder(id, random.pick(FOLDER_NAMES), parent === id ? null : parent, stamp(random), {
      position: 1024 * (1 + random.int(3)),
      ...mapped,
    });
  });
}

function links(random: Random) {
  return some(random, LINK_IDS, 0.6).map((id) => {
    const owner = random.chance(0.6)
      ? { repoId: random.pick(REPOS) }
      : { folderId: random.pick(FOLDER_IDS) };
    return link(id, owner, random.pick(URLS), stamp(random), {
      title: random.pick(['One', 'Two']),
    });
  });
}

/** A state one device could hold; keys are unique per collection, names may repeat. */
export function randomSyncData(random: Random): SyncData {
  const tags = some(random, TAG_IDS, 0.6).map((id) =>
    tag(id, random.pick(TAG_NAMES), stamp(random)),
  );
  const repoTags = REPOS.flatMap((repoId) =>
    some(random, TAG_IDS, 0.3).map((tagId) => tagging(repoId, tagId, stamp(random))),
  );
  const items = REPOS.flatMap((repoId) =>
    some(random, FOLDER_IDS, 0.25).map((folderId) => item(folderId, repoId, stamp(random))),
  );
  return data({
    repoRefs: some(random, REPOS, 0.5).map((id) => ({
      id,
      nodeId: null,
      fullName: random.chance(0.5) ? `example-org/repo-${String(id)}` : null,
    })),
    tags,
    repoTags,
    notes: some(random, REPOS, 0.5).map((repoId) =>
      note(repoId, random.pick(['first', 'second']), stamp(random)),
    ),
    followUps: some(random, REPOS, 0.3).map((repoId) => followUp(repoId, stamp(random))),
    folders: folders(random),
    folderItems: items,
    links: links(random),
    savedRepos: some(random, REPOS, 0.4).map((repoId) =>
      saved(
        repoId,
        random.chance(0.5) ? `example-org/repo-${String(repoId)}` : null,
        stamp(random),
      ),
    ),
    importBatches: some(random, ['b1', 'b2'], 0.4).map((id) =>
      batch(id, random.pick(DEVICES), stamp(random)),
    ),
    devices: Object.fromEntries(
      some(random, DEVICES, 0.6).map((device) => [device, { lastSyncedAt: at(random.int(6)) }]),
    ),
  });
}
