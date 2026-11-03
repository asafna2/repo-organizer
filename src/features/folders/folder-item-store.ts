// Repositories in folders (FR-06, T4.04): one `folderItems` record per repository in a folder,
// with its own tombstone, so an add on one device and a remove on another merge correctly (PRD
// 3.7). A repository can be in any number of folders. Adding is idempotent, and a membership
// counts for a folder and, in the views, for all of that folder's ancestors (D43). Only a live
// folder takes new repositories; deleting a folder ends its memberships (folder-store.ts).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FolderItem } from '@/shared/db/types';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive, liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import { folderItemRecordSchema } from './folder-schema';

export type FolderItemError =
  { readonly code: 'folder-not-found'; readonly messageKey: MessageKey } | UserStoreError;

export interface FolderItemStore {
  /** The live memberships of one folder (its subfolders have their own). */
  readonly listByFolder: (folderId: string) => Promise<readonly FolderItem[]>;
  /** The live memberships of one repository. */
  readonly listByRepo: (repoId: number) => Promise<readonly FolderItem[]>;
  /** Every live membership (for the repository views). */
  readonly listLive: () => Promise<readonly FolderItem[]>;
  /** Every record, tombstones included (export, Gist sync). */
  readonly findAll: () => Promise<readonly FolderItem[]>;
  /** Puts a repository in a live folder; an existing membership is returned unchanged. */
  readonly add: (folderId: string, repoId: number) => Promise<Result<FolderItem, FolderItemError>>;
  /** Puts repositories in one folder (triage, Lists import); returns the records it wrote. */
  readonly addMany: (
    folderId: string,
    repoIds: readonly number[],
  ) => Promise<Result<readonly FolderItem[], FolderItemError>>;
  /** Takes a repository out of a folder (a tombstone); nothing happens when it is not in it. */
  readonly remove: (folderId: string, repoId: number) => Promise<Result<void, FolderItemError>>;
  /** Makes `folderIds` the repository's folders (the picker); returns its live memberships. */
  readonly setFolders: (
    repoId: number,
    folderIds: readonly string[],
  ) => Promise<Result<readonly FolderItem[], FolderItemError>>;
}

const FOLDER_NOT_FOUND: FolderItemError = {
  code: 'folder-not-found',
  messageKey: 'errors.folders.notFound',
};

function liveRecord(
  meta: WriteMeta,
  previous: FolderItem | undefined,
  folderId: string,
  repoId: number,
) {
  return folderItemRecordSchema.parse({ folderId, repoId, ...liveMeta(meta, previous) });
}

function tombstone(meta: WriteMeta, record: FolderItem): FolderItem {
  return folderItemRecordSchema.parse({ ...record, ...tombstoneMeta(meta, record) });
}

function listByRepo(db: RepoOrganizerDb, repoId: number): Promise<readonly FolderItem[]> {
  return db.folderItems.where('repoId').equals(repoId).filter(isLive).toArray();
}

async function hasLiveFolders(db: RepoOrganizerDb, folderIds: readonly string[]): Promise<boolean> {
  const folders = await db.folders.bulkGet([...folderIds]);
  return folders.every((folder) => folder !== undefined && isLive(folder));
}

/**
 * Puts `repoIds` in folder `folderId`, skipping live memberships; returns the records written.
 * Runs inside the caller's transaction, which must cover `folderItems`. The folder is not checked.
 */
export async function addFolderMembers(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  folderId: string,
  repoIds: readonly number[],
): Promise<readonly FolderItem[]> {
  const ids = [...new Set(repoIds)];
  const existing = await db.folderItems.bulkGet(ids.map((repoId) => [folderId, repoId]));
  const written = ids.flatMap((repoId, index) => {
    const record = existing[index];
    return record !== undefined && isLive(record)
      ? []
      : [liveRecord(meta, record, folderId, repoId)];
  });
  await db.folderItems.bulkPut([...written]);
  return written;
}

/** Ends every live membership of folder `folderId`; runs inside the caller's transaction. */
export async function removeFolderMembers(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  folderId: string,
): Promise<number> {
  const members = await db.folderItems.where('folderId').equals(folderId).filter(isLive).toArray();
  await db.folderItems.bulkPut(members.map((member) => tombstone(meta, member)));
  return members.length;
}

function addMany(
  ctx: UserStoreContext,
  folderId: string,
  repoIds: readonly number[],
): Promise<Result<readonly FolderItem[], FolderItemError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'folderItems.add', (meta) =>
    db.transaction('rw', db.folders, db.folderItems, async () =>
      (await hasLiveFolders(db, [folderId]))
        ? ok(await addFolderMembers(db, meta, folderId, repoIds))
        : err(FOLDER_NOT_FOUND),
    ),
  );
}

function addOne(
  ctx: UserStoreContext,
  folderId: string,
  repoId: number,
): Promise<Result<FolderItem, FolderItemError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'folderItems.add', (meta) =>
    db.transaction('rw', db.folders, db.folderItems, async () => {
      if (!(await hasLiveFolders(db, [folderId]))) {
        return err(FOLDER_NOT_FOUND);
      }
      const [written] = await addFolderMembers(db, meta, folderId, [repoId]);
      const record = written ?? (await db.folderItems.get([folderId, repoId]));
      return record === undefined ? err(FOLDER_NOT_FOUND) : ok(record);
    }),
  );
}

function removeItem(
  ctx: UserStoreContext,
  folderId: string,
  repoId: number,
): Promise<Result<void, FolderItemError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'folderItems.remove', (meta) =>
    db.transaction('rw', db.folderItems, async () => {
      const existing = await db.folderItems.get([folderId, repoId]);
      if (existing !== undefined && isLive(existing)) {
        await db.folderItems.put(tombstone(meta, existing));
      }
      return ok(undefined);
    }),
  );
}

/** The writes that turn the repository's records `current` into exactly the folders `wanted`. */
function planSetFolders(
  meta: WriteMeta,
  repoId: number,
  current: readonly FolderItem[],
  wanted: ReadonlySet<string>,
): readonly FolderItem[] {
  const byFolder = new Map(current.map((record) => [record.folderId, record]));
  const added = [...wanted].flatMap((folderId) => {
    const existing = byFolder.get(folderId);
    return existing !== undefined && isLive(existing)
      ? []
      : [liveRecord(meta, existing, folderId, repoId)];
  });
  const removed = current
    .filter((record) => isLive(record) && !wanted.has(record.folderId))
    .map((record) => tombstone(meta, record));
  return [...added, ...removed];
}

function setFolders(
  ctx: UserStoreContext,
  repoId: number,
  folderIds: readonly string[],
): Promise<Result<readonly FolderItem[], FolderItemError>> {
  const { db } = ctx;
  const wanted: ReadonlySet<string> = new Set(folderIds);
  return guardedWrite(ctx, 'folderItems.setFolders', (meta) =>
    db.transaction('rw', db.folders, db.folderItems, async () => {
      if (!(await hasLiveFolders(db, [...wanted]))) {
        return err(FOLDER_NOT_FOUND);
      }
      const current = await db.folderItems.where('repoId').equals(repoId).toArray();
      await db.folderItems.bulkPut([...planSetFolders(meta, repoId, current, wanted)]);
      return ok(await listByRepo(db, repoId));
    }),
  );
}

export function createFolderItemStore(
  db: RepoOrganizerDb,
  deps: UserStoreDeps = {},
): FolderItemStore {
  const ctx = userStoreContext(db, deps);
  return {
    listByFolder: (folderId) =>
      db.folderItems.where('folderId').equals(folderId).filter(isLive).toArray(),
    listByRepo: (repoId) => listByRepo(db, repoId),
    listLive: () => db.folderItems.filter(isLive).toArray(),
    findAll: () => db.folderItems.toArray(),
    add: (folderId, repoId) => addOne(ctx, folderId, repoId),
    addMany: (folderId, repoIds) => addMany(ctx, folderId, repoIds),
    remove: (folderId, repoId) => removeItem(ctx, folderId, repoId),
    setFolders: (repoId, folderIds) => setFolders(ctx, repoId, folderIds),
  };
}
