import type { Table } from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { RepoOrganizerDb, createDb, getDb } from './db';
import { DB_NAME, DB_VERSIONS, initialSyncState } from './schema';
import type { MetaEntry } from './types';

let db: RepoOrganizerDb;

beforeEach(() => {
  db = createDb(`test-${crypto.randomUUID()}`);
});

afterEach(async () => {
  await db.delete();
});

const V2_TABLES = [
  'backups',
  'importBatches',
  'links',
  'meta',
  'notes',
  'repoTags',
  'repos',
  'savedRepos',
  'syncState',
  'tags',
];

const V3_TABLES = [...V2_TABLES, 'folderItems', 'folders', 'listsSnapshot'].toSorted();

const V4_TABLES = [...V3_TABLES, 'followUps'].toSorted();

const SYNC_META = { updatedAt: '2026-11-03T09:30:00.000Z', deletedAt: null, deviceId: 'device-1' };

function indexPaths(table: Table): readonly string[] {
  return table.schema.indexes
    .map(({ keyPath }) => (typeof keyPath === 'string' ? keyPath : (keyPath ?? []).join('+')))
    .toSorted();
}

describe('createDb (Dexie v4 on fake-indexeddb)', () => {
  it('opens version 4 with the tables of PRD 3.4', async () => {
    await db.open();

    expect(db.verno).toBe(4);
    expect(db.tables.map((table) => table.name).toSorted()).toEqual(V4_TABLES);
    expect(db.repos.schema.primKey.keyPath).toBe('id');
    expect(db.repos.schema.indexes.map((index) => index.keyPath).toSorted()).toEqual([
      'fullName',
      'nodeId',
    ]);
    expect(db.syncState.schema.primKey.keyPath).toBe('key');
    expect(db.meta.schema.primKey.keyPath).toBe('key');
  });

  it('writes a repository and reads it back by id and by its indexes', async () => {
    const repo = sampleRepo();
    await db.repos.put(repo);

    expect(await db.repos.get(repo.id)).toEqual(repo);
    expect(await db.repos.where('fullName').equals(repo.fullName).first()).toEqual(repo);
    expect(await db.repos.where('nodeId').equals('R_example_1001').count()).toBe(1);
  });

  it('keeps a repository without a node id out of the nodeId index (Gate G6)', async () => {
    await db.repos.bulkPut([
      sampleRepo(),
      sampleRepo({ id: 1002, nodeId: null, fullName: 'example-org/no-node-id' }),
    ]);

    expect(await db.repos.count()).toBe(2);
    expect(await db.repos.orderBy('nodeId').primaryKeys()).toEqual([1001]);
    expect(await db.repos.get(1002)).toMatchObject({ nodeId: null });
  });

  it('replaces a repository on put, so a rename keeps one row per id', async () => {
    await db.repos.put(sampleRepo());
    await db.repos.put(sampleRepo({ fullName: 'example-user/renamed-repo' }));

    expect(await db.repos.count()).toBe(1);
    expect(await db.repos.where('fullName').equals('example-user/example-repo').count()).toBe(0);
    expect(await db.repos.get(1001)).toMatchObject({ fullName: 'example-user/renamed-repo' });
  });

  it('writes and reads sync state per source', async () => {
    const running = { ...initialSyncState('starred'), phase: 'running' as const, runId: 'run-1' };
    await db.syncState.bulkPut([running, initialSyncState('owned')]);

    expect(await db.syncState.get('starred')).toEqual(running);
    expect(await db.syncState.get('owned')).toEqual(initialSyncState('owned'));
    expect(await db.syncState.get('gist')).toBeUndefined();
  });

  it('writes and reads meta entries', async () => {
    const entries: readonly MetaEntry[] = [
      { key: 'deviceId', value: 'device-1' },
      { key: 'schema', value: { version: 1, validatedAt: '2026-11-03T09:30:00Z' } },
    ];
    await db.meta.bulkPut([...entries]);

    expect(await db.meta.get('deviceId')).toEqual(entries[0]);
    expect(await db.meta.get('schema')).toEqual(entries[1]);
  });
});

describe('version 2 (Phase 3 user data)', () => {
  it('has the keys and indexes of PRD 3.4 for every user data table', async () => {
    await db.open();

    expect(db.tags.schema.primKey.keyPath).toBe('id');
    expect(db.tags.schema.idxByName.normalized?.unique).toBe(true);
    expect(db.repoTags.schema.primKey.keyPath).toEqual(['repoId', 'tagId']);
    expect(indexPaths(db.repoTags)).toEqual(['repoId', 'tagId']);
    expect(db.notes.schema.primKey.keyPath).toBe('repoId');
    expect(indexPaths(db.notes)).toEqual(['updatedAt']);
    expect(db.backups.schema.primKey.keyPath).toBe('id');
    expect(indexPaths(db.backups)).toEqual(['createdAt']);
    expect(db.links.schema.primKey.keyPath).toBe('id');
    expect(indexPaths(db.links)).toEqual(['folderId', 'repoId', 'updatedAt']);
    expect(db.savedRepos.schema.primKey.keyPath).toBe('repoId');
    expect(indexPaths(db.savedRepos)).toEqual(['updatedAt']);
    expect(db.importBatches.schema.primKey.keyPath).toBe('id');
    expect(indexPaths(db.importBatches)).toEqual(['createdAt']);
  });

  it('refuses a second tag with the same normalized name, tombstones included', async () => {
    const meta = { updatedAt: '2026-11-03T09:30:00Z', deletedAt: null, deviceId: 'device-1' };
    await db.tags.add({ id: 'tag-1', name: 'React', normalized: 'react', color: null, ...meta });

    await expect(
      db.tags.add({ id: 'tag-2', name: 'react', normalized: 'react', color: null, ...meta }),
    ).rejects.toThrow();
    expect(await db.tags.count()).toBe(1);
  });

  it('keeps a link out of the index of the owner it does not have (sparse indexes)', async () => {
    const meta = { updatedAt: '2026-11-03T09:30:00Z', deletedAt: null, deviceId: 'device-1' };
    const link = {
      url: 'https://example.com/',
      title: 'example.com',
      position: 1024,
      createdAt: '2026-11-03T09:30:00Z',
      ...meta,
    };
    await db.links.bulkPut([
      { id: 'link-1', repoId: 1001, folderId: null, ...link },
      { id: 'link-2', repoId: null, folderId: 'folder-1', ...link },
    ]);

    expect(await db.links.orderBy('repoId').primaryKeys()).toEqual(['link-1']);
    expect(await db.links.orderBy('folderId').primaryKeys()).toEqual(['link-2']);
  });

  it('migrates a version 1 database and keeps its repos, sync state and meta rows', async () => {
    const name = `test-migrate-${crypto.randomUUID()}`;
    const v1 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 1));
    const state = { ...initialSyncState('starred'), lastFullAt: '2026-11-02T09:30:00Z' };
    await v1.repos.bulkPut([sampleRepo(), sampleRepo({ id: 1002, fullName: 'example-org/two' })]);
    await v1.syncState.put(state);
    await v1.meta.put({ key: 'deviceId', value: 'device-1' });
    expect(v1.verno).toBe(1);
    v1.close();

    const v2 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 2));
    try {
      await v2.open();
      expect(v2.verno).toBe(2);
      expect(v2.tables.map((table) => table.name).toSorted()).toEqual(V2_TABLES);
      expect(await v2.repos.toArray()).toEqual([
        sampleRepo(),
        sampleRepo({ id: 1002, fullName: 'example-org/two' }),
      ]);
      expect(await v2.syncState.get('starred')).toEqual(state);
      expect(await v2.meta.get('deviceId')).toEqual({ key: 'deviceId', value: 'device-1' });
      expect(await v2.tags.count()).toBe(0);
      expect(await v2.savedRepos.count()).toBe(0);
    } finally {
      await v2.delete();
    }
  });
});

describe('version 3 (Phase 4 folders and the Lists snapshot)', () => {
  const folder = {
    id: 'folder-1',
    parentId: null,
    name: 'Research',
    description: null,
    position: 1024,
    githubList: null,
    ...SYNC_META,
  };

  it('has the keys and indexes of PRD 3.4: no index on parentId', async () => {
    await db.open();

    expect(db.folders.schema.primKey.keyPath).toBe('id');
    expect(indexPaths(db.folders)).toEqual([]);
    expect(db.folderItems.schema.primKey.keyPath).toEqual(['folderId', 'repoId']);
    expect(indexPaths(db.folderItems)).toEqual(['folderId', 'repoId']);
    expect(db.listsSnapshot.schema.primKey.keyPath).toBe('listId');
    expect(indexPaths(db.listsSnapshot)).toEqual([]);
  });

  it('keeps one membership per folder and repository, and a repository in several folders', async () => {
    await db.folders.bulkPut([folder, { ...folder, id: 'folder-2', name: 'Tools' }]);
    await db.folderItems.bulkPut([
      { folderId: 'folder-1', repoId: 1001, ...SYNC_META },
      { folderId: 'folder-1', repoId: 1001, ...SYNC_META, deletedAt: SYNC_META.updatedAt },
      { folderId: 'folder-2', repoId: 1001, ...SYNC_META },
    ]);

    expect(await db.folderItems.count()).toBe(2);
    expect(await db.folderItems.where('repoId').equals(1001).count()).toBe(2);
    expect(await db.folderItems.where('folderId').equals('folder-1').count()).toBe(1);
    expect(await db.folderItems.get(['folder-1', 1001])).toMatchObject({
      deletedAt: SYNC_META.updatedAt,
    });
  });

  it('stores a Lists snapshot by list id', async () => {
    const snapshot = {
      listId: 'UL_example_1',
      name: 'Reading',
      description: null,
      isPrivate: true,
      items: [{ nodeId: 'R_example_1001', repoId: 1001 }],
      fetchedAt: '2026-11-03T09:30:00.000Z',
    };
    await db.listsSnapshot.put(snapshot);

    expect(await db.listsSnapshot.get('UL_example_1')).toEqual(snapshot);
  });

  it('migrates a version 2 database and keeps every table and row of it', async () => {
    const name = `test-migrate-v2-${crypto.randomUUID()}`;
    const v2 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 2));
    const rows = {
      repos: [sampleRepo(), sampleRepo({ id: 1002, fullName: 'example-org/two' })],
      syncState: [{ ...initialSyncState('owned'), lastFullAt: '2026-11-02T09:30:00Z' }],
      meta: [{ key: 'deviceId', value: 'device-1' }],
      tags: [{ id: 'tag-1', name: 'React', normalized: 'react', color: null, ...SYNC_META }],
      repoTags: [{ repoId: 1001, tagId: 'tag-1', origin: 'manual', ...SYNC_META }],
      notes: [{ repoId: 1001, body: 'הערה', ...SYNC_META }],
      backups: [{ id: 'backup-1', createdAt: SYNC_META.updatedAt, reason: 'import', file: {} }],
      links: [
        {
          id: 'link-1',
          repoId: null,
          folderId: 'folder-1',
          url: 'https://example.com/',
          title: 'example.com',
          position: 1024,
          createdAt: SYNC_META.updatedAt,
          ...SYNC_META,
        },
      ],
      savedRepos: [
        {
          repoId: 1002,
          nodeId: null,
          fullName: 'example-org/two',
          savedAt: SYNC_META.updatedAt,
          importBatchId: null,
          ...SYNC_META,
        },
      ],
      importBatches: [
        {
          id: 'batch-1',
          ownerLogin: 'example-org',
          originDeviceId: 'device-1',
          createdAt: SYNC_META.updatedAt,
          createdFolderIds: [],
          items: [],
          undoneAt: null,
          ...SYNC_META,
        },
      ],
    };
    for (const [table, records] of Object.entries(rows)) {
      await v2.table(table).bulkPut(records);
    }
    v2.close();

    const v3 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 3));
    try {
      await v3.open();
      expect(v3.verno).toBe(3);
      expect(v3.tables.map((table) => table.name).toSorted()).toEqual(V3_TABLES);
      for (const [table, records] of Object.entries(rows)) {
        expect(await v3.table(table).toArray()).toEqual(records);
      }
      expect(await v3.folders.count()).toBe(0);
      expect(await v3.folderItems.count()).toBe(0);
      expect(await v3.listsSnapshot.count()).toBe(0);
    } finally {
      await v3.delete();
    }
  });
});

describe('version 4 (Phase 5 follow-up dates)', () => {
  const followUp = (
    repoId: number,
    nextFireAt: string | null,
    deletedAt: string | null = null,
  ) => ({
    repoId,
    dueAt: '2026-11-04T07:00:00.000Z',
    snoozedUntil: null,
    nextFireAt,
    reason: null,
    status: nextFireAt === null ? ('done' as const) : ('open' as const),
    lastNotifiedAt: null,
    ...SYNC_META,
    deletedAt,
  });

  it('keys follow-ups by repository and indexes nextFireAt (PRD 3.4)', async () => {
    await db.open();

    expect(db.followUps.schema.primKey.keyPath).toBe('repoId');
    expect(indexPaths(db.followUps)).toEqual(['nextFireAt']);
  });

  it('keeps done follow-ups and tombstones (a null nextFireAt) out of the index (A29)', async () => {
    await db.followUps.bulkPut([
      followUp(3, '2026-11-05T07:00:00.000Z'),
      followUp(1, null),
      followUp(2, '2026-11-04T07:00:00.000Z'),
      followUp(4, null, SYNC_META.updatedAt),
    ]);

    expect(await db.followUps.count()).toBe(4);
    expect(await db.followUps.orderBy('nextFireAt').primaryKeys()).toEqual([2, 3]);
    expect(
      await db.followUps.where('nextFireAt').belowOrEqual('2026-11-04T23:00:00.000Z').primaryKeys(),
    ).toEqual([2]);
  });

  it('migrates a version 3 database and keeps every table and row of it', async () => {
    const name = `test-migrate-v3-${crypto.randomUUID()}`;
    const v3 = new RepoOrganizerDb(name, DB_VERSIONS.slice(0, 3));
    const rows = {
      repos: [sampleRepo()],
      meta: [{ key: 'deviceId', value: 'device-1' }],
      notes: [{ repoId: 1001, body: 'הערה', ...SYNC_META }],
      folders: [
        {
          id: 'folder-1',
          parentId: null,
          name: 'Research',
          description: null,
          position: 1024,
          githubList: null,
          ...SYNC_META,
        },
      ],
      folderItems: [{ folderId: 'folder-1', repoId: 1001, ...SYNC_META }],
    };
    for (const [table, records] of Object.entries(rows)) {
      await v3.table(table).bulkPut(records);
    }
    v3.close();

    const v4 = createDb(name);
    try {
      await v4.open();
      expect(v4.verno).toBe(4);
      expect(v4.tables.map((table) => table.name).toSorted()).toEqual(V4_TABLES);
      for (const [table, records] of Object.entries(rows)) {
        expect(await v4.table(table).toArray()).toEqual(records);
      }
      expect(await v4.followUps.count()).toBe(0);
    } finally {
      await v4.delete();
    }
  });
});

describe('schema versions', () => {
  it('upgrades the current database to a later version and keeps its data', async () => {
    const name = `test-upgrade-${crypto.randomUUID()}`;
    const next = Math.max(...DB_VERSIONS.map((entry) => entry.version)) + 1;
    const current = createDb(name);
    await current.repos.put(sampleRepo());
    current.close();

    const later = new RepoOrganizerDb(name, [
      ...DB_VERSIONS,
      {
        version: next,
        stores: { scratch: 'repoId' },
        upgrade: async (transaction) => {
          await transaction.table('scratch').put({ repoId: 1001, note: 'migrated' });
        },
      },
    ]);

    try {
      await later.open();
      expect(later.verno).toBe(next);
      expect(await later.repos.get(1001)).toEqual(sampleRepo());
      expect(await later.table('scratch').get(1001)).toEqual({ repoId: 1001, note: 'migrated' });
    } finally {
      await later.delete();
    }
  });
});

describe('getDb', () => {
  it('returns one shared instance of the repo-organizer database', () => {
    expect(getDb()).toBe(getDb());
    expect(getDb().name).toBe(DB_NAME);
  });
});
