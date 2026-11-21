import {
  EMPTY_SYNC_DATA,
  type GistSavedRepo,
  type SyncData,
} from '../../src/features/gist-sync/sync-data';
import type {
  Folder,
  FolderItem,
  FollowUp,
  ImportBatch,
  Link,
  Note,
  RepoTag,
  SyncMeta,
  Tag,
} from '../../src/shared/db/types';

// Record builders for the Gist sync tests (Phase 8): small records with readable stamps.

export const T0 = Date.parse('2026-11-19T09:00:00.000Z');

/** The stamp `minutes` after T0. */
export function at(minutes: number): string {
  return new Date(T0 + minutes * 60_000).toISOString();
}

/** SyncMeta written by `deviceId` at minute `minutes`; a tombstone when `deleted`. */
export function meta(minutes: number, deviceId = 'device-a', deleted = false): SyncMeta {
  const updatedAt = at(minutes);
  return { updatedAt, deletedAt: deleted ? updatedAt : null, deviceId };
}

export function data(parts: Partial<SyncData>): SyncData {
  return { ...EMPTY_SYNC_DATA, ...parts };
}

export function tag(id: string, name: string, stamp: SyncMeta = meta(0)): Tag {
  return { id, name, normalized: name.toLowerCase(), color: null, ...stamp };
}

export function tagging(repoId: number, tagId: string, stamp: SyncMeta = meta(0)): RepoTag {
  return { repoId, tagId, origin: 'manual', ...stamp };
}

export function note(repoId: number, body: string, stamp: SyncMeta = meta(0)): Note {
  return { repoId, body: stamp.deletedAt === null ? body : '', ...stamp };
}

export function followUp(repoId: number, stamp: SyncMeta = meta(0)): FollowUp {
  const dueAt = '2026-12-01T09:00:00.000Z';
  return {
    repoId,
    dueAt,
    snoozedUntil: null,
    nextFireAt: stamp.deletedAt === null ? dueAt : null,
    reason: null,
    status: 'open',
    lastNotifiedAt: null,
    ...stamp,
  };
}

export function folder(
  id: string,
  name: string,
  parentId: string | null = null,
  stamp: SyncMeta = meta(0),
  extra: Partial<Folder> = {},
): Folder {
  return {
    id,
    parentId,
    name,
    description: null,
    position: 1024,
    githubList: null,
    ...stamp,
    ...extra,
  };
}

export function item(folderId: string, repoId: number, stamp: SyncMeta = meta(0)): FolderItem {
  return { folderId, repoId, ...stamp };
}

export function link(
  id: string,
  owner: { readonly repoId: number } | { readonly folderId: string },
  url: string,
  stamp: SyncMeta = meta(0),
  extra: Partial<Link> = {},
): Link {
  return {
    id,
    repoId: 'repoId' in owner ? owner.repoId : null,
    folderId: 'folderId' in owner ? owner.folderId : null,
    url,
    title: new URL(url).hostname,
    position: 1024,
    createdAt: stamp.updatedAt,
    ...stamp,
    ...extra,
  };
}

export function saved(
  repoId: number,
  fullName: string | null,
  stamp: SyncMeta = meta(0),
  extra: Partial<GistSavedRepo> = {},
): GistSavedRepo {
  return {
    repoId,
    nodeId: null,
    fullName,
    savedAt: stamp.updatedAt,
    importBatchId: null,
    ...stamp,
    ...extra,
  };
}

export function batch(
  id: string,
  originDeviceId: string,
  stamp: SyncMeta = meta(0),
  extra: Partial<ImportBatch> = {},
): ImportBatch {
  return {
    id,
    ownerLogin: 'example-org',
    originDeviceId,
    createdAt: stamp.updatedAt,
    createdFolderIds: [],
    items: [{ repoId: 3001, action: 'star', folderId: null, status: 'pending' }],
    undoneAt: null,
    ...stamp,
    ...extra,
  };
}
