import { sampleRepo } from './repos';

// One row in every table of schema version 7, for the migration test of version 8 (Phase 8): the
// user has real data, so a migration must keep every row of every table.

const SYNC_META = { updatedAt: '2026-11-03T09:30:00.000Z', deletedAt: null, deviceId: 'device-1' };

export const V7_ROWS: Readonly<Record<string, readonly unknown[]>> = {
  repos: [sampleRepo(), sampleRepo({ id: 1002, fullName: 'example-user/fork', isFork: true })],
  syncState: [
    {
      key: 'owned',
      phase: 'idle',
      mode: null,
      runId: null,
      nextUrl: null,
      checkpointAt: null,
      highWaterMark: null,
      etag: null,
      lastFullAt: '2026-11-02T09:30:00.000Z',
      lastSuccessAt: null,
      lastError: null,
      skippedItems: 0,
      secondaryLimits: 0,
    },
  ],
  meta: [{ key: 'deviceId', value: 'device-1' }],
  tags: [{ id: 'tag-1', name: 'React', normalized: 'react', color: null, ...SYNC_META }],
  repoTags: [{ repoId: 1001, tagId: 'tag-1', origin: 'manual', ...SYNC_META }],
  notes: [{ repoId: 1001, body: 'Read the release notes first.', ...SYNC_META }],
  backups: [{ id: 'backup-1', createdAt: SYNC_META.updatedAt, reason: 'import', file: {} }],
  links: [
    {
      id: 'link-1',
      repoId: 1001,
      folderId: null,
      url: 'https://example.com/',
      title: 'example.com',
      position: 1024,
      createdAt: SYNC_META.updatedAt,
      ...SYNC_META,
    },
  ],
  savedRepos: [
    {
      repoId: 1003,
      nodeId: null,
      fullName: 'example-org/kept',
      savedAt: SYNC_META.updatedAt,
      importBatchId: 'batch-1',
      ...SYNC_META,
    },
  ],
  importBatches: [
    {
      id: 'batch-1',
      ownerLogin: 'example-org',
      originDeviceId: 'device-1',
      createdAt: SYNC_META.updatedAt,
      createdFolderIds: ['folder-1'],
      items: [{ repoId: 1003, action: 'save', folderId: 'folder-1', status: 'done' }],
      undoneAt: null,
      ...SYNC_META,
    },
  ],
  folders: [
    {
      id: 'folder-1',
      parentId: null,
      name: 'example-org',
      description: 'A summary of this owner, as the user wrote it.',
      position: 1024,
      githubList: null,
      ...SYNC_META,
    },
  ],
  folderItems: [{ folderId: 'folder-1', repoId: 1003, ...SYNC_META }],
  listsSnapshot: [
    {
      listId: 'UL_1',
      name: 'Reading',
      description: null,
      isPrivate: true,
      items: [{ nodeId: 'R_example_1001', repoId: 1001 }],
      fetchedAt: SYNC_META.updatedAt,
      folderId: null,
    },
  ],
  followUps: [
    {
      repoId: 1001,
      dueAt: '2026-11-10T09:00:00.000Z',
      snoozedUntil: null,
      nextFireAt: '2026-11-10T09:00:00.000Z',
      reason: null,
      status: 'open',
      lastNotifiedAt: null,
      ...SYNC_META,
    },
  ],
  undoLog: [
    {
      id: 'undo-1',
      createdAt: '2026-11-03T10:00:00.000Z',
      label: { action: 'tag', count: 1, name: 'React', target: null },
    },
  ],
  undoItems: [{ entryId: 'undo-1', seq: 0, repoId: 1001, patches: [], restar: null }],
  noteVersions: [
    {
      repoId: 1001,
      body: 'The note before the edits.',
      savedAt: SYNC_META.updatedAt,
      noteUpdatedAt: SYNC_META.updatedAt,
    },
  ],
  forkStatus: [
    {
      repoId: 1002,
      fullName: 'example-user/fork',
      parentFullName: 'example-org/upstream',
      parentKey: 'example-org/upstream',
      state: 'behind',
      aheadBy: 0,
      behindBy: 3,
      checkedAt: '2026-11-08T09:00:00.000Z',
    },
  ],
};
