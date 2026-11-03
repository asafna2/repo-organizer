import type { ExportFile, FollowUp, Link } from '../../src/shared/db/types';
import { folderFixture, folderItemFixture } from './folders';

// Synthetic export files for the export and import tests (owner `example-org` only).

export const FILE_STAMP = '2026-11-01T10:00:00.000Z';
export const FILE_META = { updatedAt: FILE_STAMP, deletedAt: null, deviceId: 'device-a' } as const;

const V2_ONLY: ReadonlySet<string> = new Set(['links', 'savedRepos', 'importBatches']);

export function linkFixture(overrides: Partial<Link> = {}): Link {
  return {
    id: 'link-a',
    repoId: 101,
    folderId: null,
    url: 'https://drive.google.com/file/d/abc',
    title: 'Spec',
    position: 1024,
    createdAt: FILE_STAMP,
    ...FILE_META,
    ...overrides,
  };
}

/** An open follow-up on 101, snoozed past its due date, with a Hebrew reason. */
export function fileFollowUp(overrides: Partial<FollowUp> = {}): FollowUp {
  return {
    repoId: 101,
    dueAt: '2026-11-02T07:00:00.000Z',
    snoozedUntil: '2026-11-04T07:00:00.000Z',
    nextFireAt: '2026-11-04T07:00:00.000Z',
    reason: 'לבדוק את ה-release הבא',
    status: 'open',
    lastNotifiedAt: '2026-11-02T07:00:00.000Z',
    ...FILE_META,
    ...overrides,
  };
}

/** A valid version 2 file: one record of each kind, a tombstone, and Hebrew text. */
export function exportFileFixture(overrides: Partial<ExportFile> = {}): ExportFile {
  return {
    format: 'repo-organizer-export',
    schemaVersion: 2,
    exportedAt: '2026-11-02T08:00:00.000Z',
    appVersion: '0.1.0',
    repoRefs: [
      { id: 101, nodeId: 'R_example_101', fullName: 'example-org/alpha' },
      { id: 102, nodeId: null, fullName: 'example-org/beta' },
    ],
    tags: [
      { id: 'tag-a', name: 'Research', normalized: 'research', color: 'mint', ...FILE_META },
      { id: 'tag-b', name: 'כלים', normalized: 'כלים', color: null, ...FILE_META },
    ],
    repoTags: [
      { repoId: 101, tagId: 'tag-a', origin: 'manual', ...FILE_META },
      { repoId: 102, tagId: 'tag-b', origin: 'manual', ...FILE_META, deletedAt: FILE_STAMP },
    ],
    notes: [{ repoId: 101, body: 'הערה בעברית about the spec', ...FILE_META }],
    followUps: [fileFollowUp()],
    folders: [],
    folderItems: [],
    links: [linkFixture()],
    savedRepos: [
      {
        repoId: 102,
        nodeId: null,
        fullName: 'example-org/beta',
        savedAt: FILE_STAMP,
        importBatchId: 'batch-a',
        ...FILE_META,
      },
    ],
    importBatches: [
      {
        id: 'batch-a',
        ownerLogin: 'example-org',
        originDeviceId: 'device-a',
        createdAt: FILE_STAMP,
        createdFolderIds: [],
        items: [{ repoId: 102, action: 'save', folderId: null, status: 'done' }],
        undoneAt: null,
        ...FILE_META,
      },
    ],
    ...overrides,
  };
}

/** The same data as a version 1 file, which had no links, saved repositories or import batches. */
export function v1FileFixture(): Readonly<Record<string, unknown>> {
  const entries = Object.entries(exportFileFixture()).filter(([key]) => !V2_ONLY.has(key));
  return { ...Object.fromEntries(entries), schemaVersion: 1 };
}

/**
 * The valid file plus a folder tree: Research with its subfolder Papers, and a deleted Old; 101
 * in Papers, 102 in Research (and once in Old, now ended); and a link owned by Research.
 */
export function folderFileFixture(overrides: Partial<ExportFile> = {}): ExportFile {
  return exportFileFixture({
    folders: [
      folderFixture('folder-a', { name: 'Research' }),
      folderFixture('folder-b', { name: 'Papers', parentId: 'folder-a' }),
      folderFixture('folder-c', { name: 'Old', position: 2048, deletedAt: FILE_STAMP }),
    ],
    folderItems: [
      folderItemFixture('folder-a', 102),
      folderItemFixture('folder-b', 101),
      folderItemFixture('folder-c', 102, { deletedAt: FILE_STAMP }),
    ],
    links: [
      linkFixture(),
      linkFixture({
        id: 'link-f',
        repoId: null,
        folderId: 'folder-a',
        url: 'https://example.com/folder',
      }),
    ],
    ...overrides,
  });
}

/** A file with no user records at all. */
export function emptyExportFile(overrides: Partial<ExportFile> = {}): ExportFile {
  return exportFileFixture({
    repoRefs: [],
    tags: [],
    repoTags: [],
    notes: [],
    followUps: [],
    links: [],
    savedRepos: [],
    importBatches: [],
    ...overrides,
  });
}
