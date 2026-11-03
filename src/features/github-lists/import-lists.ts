// The one-time read import of existing GitHub Lists as top-level folders (FR-14, T4.10; PRD 3.8).
// Every list and item is read first (lists-read.ts); then one transaction writes: each list
// becomes a top-level folder, or joins the live top-level folder of its name in any spelling
// (whose description stays the user's), and its repositories become memberships of that folder.
// The folders are plain folders: mapping one to its list for write-back is an opt-in of Phase 9,
// so `githubList` stays null. The read is kept as the Lists snapshot for the "not in any list"
// filter. Running it again adds only what is new: the import is idempotent. Under the interim
// default of Gate G1, a token that cannot read Lists makes it a documented skip that writes
// nothing; any other failure writes nothing either. No mutation is ever sent to GitHub.
import { z } from 'zod';
import type { GitHubApiError } from '@/features/github-api/errors';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import { addFolderMembers } from '@/features/folders/folder-item-store';
import { folderNameKey, parseFolderName } from '@/features/folders/folder-name';
import { FOLDER_DESCRIPTION_MAX, folderRecordSchema } from '@/features/folders/folder-schema';
import { buildFolderTree } from '@/features/folders/folder-tree';
import { positionAtEnd } from '@/features/links/link-order';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Folder, IsoDateTime, ListSnapshot } from '@/shared/db/types';
import { isoDateTimeSchema, repoIdSchema } from '@/shared/db/user-schema';
import { guardedWrite, userStoreContext, type UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import {
  createSyncMetaSource,
  liveMeta,
  type SyncMetaSource,
  type WriteMeta,
} from '@/shared/sync-meta/sync-meta';
import { systemClock, type Clock } from '@/shared/time/clock';
import { readViewerLists, type ListRead, type ListsRead } from './lists-read';

export interface ListsImportDeps {
  readonly db: RepoOrganizerDb;
  /** A client on a token that can read Lists (Gate G1 interim default: a classic `user` token). */
  readonly client: GraphQLClient;
  readonly clock?: Clock;
  readonly logger?: Logger;
  readonly meta?: SyncMetaSource;
  /** Ids of new folders; `crypto.randomUUID()` by default. */
  readonly newId?: () => string;
}

export type ListsImportResult =
  | {
      readonly status: 'imported';
      readonly lists: number;
      readonly foldersCreated: number;
      readonly foldersReused: number;
      readonly itemsAdded: number;
      /** Items without a REST id, or of a list whose name cannot be a folder name. */
      readonly itemsSkipped: number;
      readonly requests: number;
    }
  | { readonly status: 'skipped'; readonly reason: 'no-access'; readonly messageKey: MessageKey };

export type ListsImportError = GitHubApiError | UserStoreError;

interface Totals {
  readonly tops: readonly Folder[];
  readonly foldersCreated: number;
  readonly foldersReused: number;
  readonly itemsAdded: number;
  readonly itemsSkipped: number;
}

interface Writer {
  readonly db: RepoOrganizerDb;
  readonly meta: WriteMeta;
  readonly newId: () => string;
}

const listSnapshotSchema: z.ZodType<ListSnapshot> = z
  .object({
    listId: z.string().min(1).max(100),
    name: z.string().min(1).max(100),
    description: z.string().max(1000).nullable(),
    isPrivate: z.boolean(),
    items: z
      .array(
        z
          .object({ nodeId: z.string().min(1).max(100), repoId: repoIdSchema.nullable() })
          .readonly(),
      )
      .readonly(),
    fetchedAt: isoDateTimeSchema,
  })
  .readonly();

function snapshotOf(list: ListRead, fetchedAt: IsoDateTime): ListSnapshot {
  const items = list.items.map(({ nodeId, repoId }) => ({ nodeId, repoId }));
  const { id: listId, name, description, isPrivate } = list;
  return listSnapshotSchema.parse({ listId, name, description, isPrivate, items, fetchedAt });
}

async function createTopFolder(
  writer: Writer,
  tops: readonly Folder[],
  name: string,
  description: string | null,
): Promise<Folder> {
  const clean = (description ?? '').trim().slice(0, FOLDER_DESCRIPTION_MAX);
  const folder = folderRecordSchema.parse({
    ...{ id: writer.newId(), parentId: null, name, description: clean === '' ? null : clean },
    ...{ position: positionAtEnd(tops), githubList: null, ...liveMeta(writer.meta) },
  });
  await writer.db.folders.put(folder);
  return folder;
}

/** One list into its folder: found by name at the top level, or made there. */
async function importOne(writer: Writer, totals: Totals, list: ListRead): Promise<Totals> {
  const name = parseFolderName(list.name);
  if (!name.success) {
    return { ...totals, itemsSkipped: totals.itemsSkipped + list.items.length };
  }
  const repoIds = list.items.flatMap((item) => (item.repoId === null ? [] : [item.repoId]));
  const existing = totals.tops.find((folder) => folderNameKey(folder.name) === name.data.key);
  const folder =
    existing ?? (await createTopFolder(writer, totals.tops, name.data.name, list.description));
  const added = await addFolderMembers(writer.db, writer.meta, folder.id, repoIds);
  return {
    tops: existing === undefined ? [...totals.tops, folder] : totals.tops,
    foldersCreated: totals.foldersCreated + (existing === undefined ? 1 : 0),
    foldersReused: totals.foldersReused + (existing === undefined ? 0 : 1),
    itemsAdded: totals.itemsAdded + added.length,
    itemsSkipped: totals.itemsSkipped + list.items.length - repoIds.length,
  };
}

async function writeImport(
  writer: Writer,
  read: ListsRead,
  fetchedAt: IsoDateTime,
): Promise<ListsImportResult> {
  const { db } = writer;
  const tree = buildFolderTree(await db.folders.toArray());
  let totals: Totals = {
    tops: tree.roots.map((node) => node.folder),
    ...{ foldersCreated: 0, foldersReused: 0, itemsAdded: 0, itemsSkipped: 0 },
  };
  for (const list of read.lists) {
    totals = await importOne(writer, totals, list);
  }
  await db.listsSnapshot.clear();
  await db.listsSnapshot.bulkPut(read.lists.map((list) => snapshotOf(list, fetchedAt)));
  const { foldersCreated, foldersReused, itemsAdded, itemsSkipped } = totals;
  const counts = { foldersCreated, foldersReused, itemsAdded, itemsSkipped };
  return { status: 'imported', lists: read.lists.length, ...counts, requests: read.requests };
}

/** Imports the viewer's Lists as top-level folders; see the file comment for the rules. */
export async function importLists(
  deps: ListsImportDeps,
): Promise<Result<ListsImportResult, ListsImportError>> {
  const log = deps.logger ?? sharedLogger;
  const clock = deps.clock ?? systemClock;
  const read = await readViewerLists(deps.client);
  if (!read.success) {
    if (read.error.code === 'no-access') {
      log.info('The Lists import was skipped: the token cannot read Lists.');
      return ok({ status: 'skipped', reason: 'no-access', messageKey: read.error.messageKey });
    }
    log.warn('The Lists import failed; nothing was changed.', { code: read.error.code });
    return err(read.error);
  }
  const { db } = deps;
  const ctx = userStoreContext(db, {
    meta: deps.meta ?? createSyncMetaSource(db, { clock }),
    logger: log,
    ...(deps.newId === undefined ? {} : { newId: deps.newId }),
  });
  const fetchedAt = new Date(clock.now()).toISOString();
  return guardedWrite(ctx, 'lists.import', (meta) =>
    db.transaction('rw', db.folders, db.folderItems, db.listsSnapshot, async () => {
      const result = await writeImport({ db, meta, newId: ctx.newId }, read.data, fetchedAt);
      log.info('Imported GitHub Lists as folders.', { lists: read.data.lists.length });
      return ok(result);
    }),
  );
}
