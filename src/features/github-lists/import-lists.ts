// The one-time read import of existing GitHub Lists as top-level folders (FR-14, T4.10; PRD 3.8).
// Every list and item is read first (lists-read.ts); then one transaction writes: each list
// becomes a top-level folder, or joins the live top-level folder of its name in any spelling
// (whose description stays the user's), and its repositories become memberships of that folder.
// The folders are plain folders: mapping one to its list for write-back is an opt-in of Phase 9,
// so `githubList` stays null. The read is kept as the Lists snapshot for the "not in any list"
// filter, with the folder of each list. Under the interim default of Gate G1, a token that cannot
// read Lists makes it a documented skip that writes nothing; any other failure writes nothing
// either. No mutation is ever sent to GitHub.
//
// Running it again never reverts the user (Phase 4 review M4): a list finds its folder again by
// the id in the snapshot, wherever the user renamed or moved it; only the items that are new since
// the last import are added; a membership the user ended after the last import is not brought
// back; and a folder the user deleted since is not made again (its items count as skipped). A read
// that finds no lists keeps the snapshot of the last one and reports zero lists (review L10).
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
  isLive,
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
      /** 0: the read found no lists, and nothing changed (review L10). */
      readonly lists: number;
      readonly foldersCreated: number;
      readonly foldersReused: number;
      readonly itemsAdded: number;
      /**
       * Items without a REST id, or of a list whose name cannot be a folder name, or of a list
       * whose folder the user deleted after the last import.
       */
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
  readonly snapshot: readonly ListSnapshot[];
}

interface Writer {
  readonly db: RepoOrganizerDb;
  readonly meta: WriteMeta;
  readonly newId: () => string;
  readonly fetchedAt: IsoDateTime;
  /** The snapshot of the last import, by list id. */
  readonly previous: ReadonlyMap<string, ListSnapshot>;
  /** When the last import read the lists; null before the first one. */
  readonly since: IsoDateTime | null;
}

/** Where a list's items go this time. */
interface Placement {
  /** The live folder for the items, or null when there is none to use. */
  readonly folder: Folder | null;
  /** The folder the snapshot keeps for the list (a deleted one stays, so it is not made again). */
  readonly folderId: string | null;
  readonly made: boolean;
  /** Whether the folder is the one of the last import (its earlier items were imported then). */
  readonly known: boolean;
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
    folderId: z.string().min(1).max(64).nullable(),
  })
  .readonly();

function snapshotOf(list: ListRead, fetchedAt: IsoDateTime, folderId: string | null) {
  const items = list.items.map(({ nodeId, repoId }) => ({ nodeId, repoId }));
  const { id: listId, name, description, isPrivate } = list;
  const row = { listId, name, description, isPrivate, items, fetchedAt, folderId };
  return listSnapshotSchema.parse(row);
}

/** The snapshot of the last import as stored; a row that fails its schema is left out. */
async function readPrevious(db: RepoOrganizerDb): Promise<readonly ListSnapshot[]> {
  return (await db.listsSnapshot.toArray()).flatMap((row) => {
    const parsed = listSnapshotSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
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

/** The folder of the last import if the snapshot names one, else the top-level folder of its name. */
async function placeList(
  writer: Writer,
  tops: readonly Folder[],
  list: ListRead,
): Promise<Placement> {
  const knownId = writer.previous.get(list.id)?.folderId ?? null;
  if (knownId !== null) {
    const known = await writer.db.folders.get(knownId);
    const live = known !== undefined && isLive(known) ? known : null;
    return { folder: live, folderId: knownId, made: false, known: true };
  }
  const name = parseFolderName(list.name);
  if (!name.success) {
    return { folder: null, folderId: null, made: false, known: false };
  }
  const existing = tops.find((folder) => folderNameKey(folder.name) === name.data.key);
  const folder =
    existing ?? (await createTopFolder(writer, tops, name.data.name, list.description));
  return { folder, folderId: folder.id, made: existing === undefined, known: false };
}

/** The repositories to add: new since the last import, without memberships ended since then. */
async function newMembers(writer: Writer, place: Placement, list: ListRead) {
  const before = place.known ? (writer.previous.get(list.id)?.items ?? []) : [];
  const imported: ReadonlySet<number | null> = new Set(before.map((item) => item.repoId));
  const fresh = [
    ...new Set(
      list.items.flatMap((item) =>
        item.repoId === null || imported.has(item.repoId) ? [] : [item.repoId],
      ),
    ),
  ];
  const { since } = writer;
  if (place.folder === null || since === null) {
    return fresh;
  }
  const folderId = place.folder.id;
  const records = await writer.db.folderItems.bulkGet(fresh.map((repoId) => [folderId, repoId]));
  const endedSince = (index: number) => {
    const ended = records[index]?.deletedAt ?? null;
    return ended !== null && Date.parse(ended) > Date.parse(since);
  };
  return fresh.filter((_, index) => !endedSince(index));
}

/** One list into its folder (see the file comment). */
async function importOne(writer: Writer, totals: Totals, list: ListRead): Promise<Totals> {
  const place = await placeList(writer, totals.tops, list);
  const { folder } = place;
  const withId = list.items.filter((item) => item.repoId !== null).length;
  const repoIds = folder === null ? [] : await newMembers(writer, place, list);
  const added =
    folder === null ? [] : await addFolderMembers(writer.db, writer.meta, folder.id, repoIds);
  return {
    tops: place.made && folder !== null ? [...totals.tops, folder] : totals.tops,
    foldersCreated: totals.foldersCreated + (place.made ? 1 : 0),
    foldersReused: totals.foldersReused + (folder !== null && !place.made ? 1 : 0),
    itemsAdded: totals.itemsAdded + added.length,
    itemsSkipped: totals.itemsSkipped + list.items.length - (folder === null ? 0 : withId),
    snapshot: [...totals.snapshot, snapshotOf(list, writer.fetchedAt, place.folderId)],
  };
}

const NOTHING = { foldersCreated: 0, foldersReused: 0, itemsAdded: 0, itemsSkipped: 0 };

async function writeImport(
  start: Omit<Writer, 'previous' | 'since'>,
  read: ListsRead,
): Promise<ListsImportResult> {
  const { db } = start;
  if (read.lists.length === 0) {
    return { status: 'imported', lists: 0, ...NOTHING, requests: read.requests };
  }
  const previous = await readPrevious(db);
  const stamps = previous.map((row) => row.fetchedAt).toSorted();
  const writer: Writer = {
    ...start,
    previous: new Map(previous.map((row) => [row.listId, row])),
    since: stamps.at(-1) ?? null,
  };
  const tops = buildFolderTree(await db.folders.toArray()).roots.map((node) => node.folder);
  let totals: Totals = { tops, ...NOTHING, snapshot: [] };
  for (const list of read.lists) {
    totals = await importOne(writer, totals, list);
  }
  await db.listsSnapshot.clear();
  await db.listsSnapshot.bulkPut([...totals.snapshot]);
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
      const result = await writeImport({ db, meta, newId: ctx.newId, fetchedAt }, read.data);
      log.info('Imported GitHub Lists as folders.', { lists: read.data.lists.length });
      return ok(result);
    }),
  );
}
