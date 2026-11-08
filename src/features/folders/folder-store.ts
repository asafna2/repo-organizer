// Folders (FR-06, FR-18; T4.03, T4.14, the store actions of T4.17, and T4.13's deletion of folder
// links). Every write reads all folders and checks the tree in memory (there is no `parentId`
// index; there are hundreds of folders at most): a new folder goes at the end of its siblings,
// at most four levels deep (D41); no two siblings share a name after trim, NFC and case folding;
// a move takes the folder's subtree along and refuses its own subtree and any place where the
// subtree would pass level 4. Deleting a folder (D42) leaves a tombstone, lifts its direct
// subfolders one level into its place (" (2)" on a name clash), and ends its own memberships and
// links; repositories are never deleted, and the subfolders keep their memberships and links.
import { positionAtEnd } from '@/features/links/link-order';
import { removeOwnerLinks } from '@/features/links/link-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Folder } from '@/shared/db/types';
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
import { removeFolderMembers } from './folder-item-store';
import {
  FOLDER_NAME_MAX,
  folderNameKey,
  parseFolderName,
  type FolderNameIssue,
} from './folder-name';
import { childrenOf, placeFolder, planLift } from './folder-order';
import { FOLDER_DESCRIPTION_MAX, folderRecordSchema } from './folder-schema';
import {
  MAX_FOLDER_DEPTH,
  buildFolderTree,
  canAddSubfolder,
  checkMove,
  compareFolders,
  type FolderTree,
} from './folder-tree';

export type FolderError =
  | {
      readonly code: 'invalid-name';
      readonly issue: FolderNameIssue;
      readonly max: number;
      readonly messageKey: MessageKey;
    }
  | { readonly code: 'description-too-long'; readonly max: number; readonly messageKey: MessageKey }
  | { readonly code: 'duplicate-name'; readonly existing: Folder; readonly messageKey: MessageKey }
  | { readonly code: 'too-deep'; readonly max: number; readonly messageKey: MessageKey }
  | { readonly code: 'into-itself'; readonly messageKey: MessageKey }
  | { readonly code: 'parent-not-found'; readonly messageKey: MessageKey }
  | { readonly code: 'not-found'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface NewFolderInput {
  readonly name: string;
  /** Null or missing: a top-level folder. */
  readonly parentId?: string | null;
  /** Trimmed; empty or missing: no description. */
  readonly description?: string | null;
}

export interface FolderRemoval {
  /** The deleted folder, now a tombstone. */
  readonly removed: Folder;
  /** Its direct subfolders, one level up, renamed with " (2)" where the name was taken. */
  readonly lifted: readonly Folder[];
  /** How many memberships and folder links of the deleted folder became tombstones. */
  readonly items: number;
  readonly links: number;
}

export interface FolderStore {
  /** Live folders, by position and then id (build the tree with `buildFolderTree`). */
  readonly list: () => Promise<readonly Folder[]>;
  /** Every folder, tombstones included (export, Gist sync). */
  readonly findAll: () => Promise<readonly Folder[]>;
  readonly findById: (id: string) => Promise<Folder | null>;
  /** A new folder at the end of its siblings. */
  readonly create: (input: NewFolderInput) => Promise<Result<Folder, FolderError>>;
  readonly rename: (id: string, name: string) => Promise<Result<Folder, FolderError>>;
  readonly setDescription: (
    id: string,
    description: string | null,
  ) => Promise<Result<Folder, FolderError>>;
  /** Moves a folder and its subtree under `parentId` (null: the top level), at `toIndex`. */
  readonly move: (
    id: string,
    parentId: string | null,
    toIndex?: number,
  ) => Promise<Result<Folder, FolderError>>;
  /** D42: deletes a folder and lifts its direct subfolders one level. */
  readonly remove: (id: string) => Promise<Result<FolderRemoval, FolderError>>;
}

const NOT_FOUND: FolderError = { code: 'not-found', messageKey: 'errors.folders.notFound' };
const PARENT_NOT_FOUND: FolderError = {
  code: 'parent-not-found',
  messageKey: 'errors.folders.parentNotFound',
};
const INTO_ITSELF: FolderError = { code: 'into-itself', messageKey: 'errors.folders.intoItself' };
const TOO_DEEP: FolderError = {
  code: 'too-deep',
  max: MAX_FOLDER_DEPTH,
  messageKey: 'errors.folders.tooDeep',
};
const DESCRIPTION_TOO_LONG: FolderError = {
  code: 'description-too-long',
  max: FOLDER_DESCRIPTION_MAX,
  messageKey: 'errors.folders.descriptionTooLong',
};

function invalidName(issue: FolderNameIssue): FolderError {
  const messageKey = issue === 'empty' ? 'errors.folders.empty' : 'errors.folders.tooLong';
  return { code: 'invalid-name', issue, max: FOLDER_NAME_MAX, messageKey };
}

function duplicateName(existing: Folder): FolderError {
  return { code: 'duplicate-name', existing, messageKey: 'errors.folders.duplicateName' };
}

function cleanDescription(input: string | null | undefined): Result<string | null, FolderError> {
  const trimmed = (input ?? '').trim();
  if (trimmed.length > FOLDER_DESCRIPTION_MAX) {
    return err(DESCRIPTION_TOO_LONG);
  }
  return ok(trimmed === '' ? null : trimmed);
}

async function readTree(db: RepoOrganizerDb): Promise<FolderTree> {
  return buildFolderTree(await db.folders.toArray());
}

function sameName(siblings: readonly Folder[], key: string, exceptId?: string): Folder | undefined {
  return siblings.find((sibling) => sibling.id !== exceptId && folderNameKey(sibling.name) === key);
}

async function putFolders(
  db: RepoOrganizerDb,
  meta: WriteMeta,
  folders: readonly Folder[],
): Promise<readonly Folder[]> {
  const stamped = folders.map((folder) =>
    folderRecordSchema.parse({ ...folder, ...liveMeta(meta, folder) }),
  );
  await db.folders.bulkPut([...stamped]);
  return stamped;
}

function createFolder(
  ctx: UserStoreContext,
  input: NewFolderInput,
): Promise<Result<Folder, FolderError>> {
  const name = parseFolderName(input.name);
  const description = cleanDescription(input.description);
  if (!name.success) {
    return Promise.resolve(err(invalidName(name.error)));
  }
  if (!description.success) {
    return Promise.resolve(description);
  }
  const parentId = input.parentId ?? null;
  const { db } = ctx;
  return guardedWrite(ctx, 'folders.create', (meta) =>
    db.transaction('rw', db.folders, async (): Promise<Result<Folder, FolderError>> => {
      const tree = await readTree(db);
      if (parentId !== null && !tree.byId.has(parentId)) {
        return err(PARENT_NOT_FOUND);
      }
      if (!canAddSubfolder(tree, parentId)) {
        return err(TOO_DEEP);
      }
      const siblings = childrenOf(tree, parentId);
      const clash = sameName(siblings, name.data.key);
      if (clash !== undefined) {
        return err(duplicateName(clash));
      }
      const fields = { name: name.data.name, description: description.data, githubList: null };
      const position = positionAtEnd(siblings);
      const folder = { id: ctx.newId(), parentId, ...fields, position, ...liveMeta(meta) };
      const created = folderRecordSchema.parse(folder);
      await db.folders.put(created);
      return ok(created);
    }),
  );
}

/** Runs `change` on a live folder and its siblings, then writes the folder it returns. */
function updateFolder(
  ctx: UserStoreContext,
  operation: string,
  id: string,
  change: (folder: Folder, siblings: readonly Folder[]) => Result<Folder, FolderError>,
): Promise<Result<Folder, FolderError>> {
  const { db } = ctx;
  return guardedWrite(ctx, operation, (meta) =>
    db.transaction('rw', db.folders, async (): Promise<Result<Folder, FolderError>> => {
      const tree = await readTree(db);
      const node = tree.byId.get(id);
      if (node === undefined) {
        return err(NOT_FOUND);
      }
      const changed = change(node.folder, childrenOf(tree, node.folder.parentId));
      if (!changed.success) {
        return changed;
      }
      const [written] = await putFolders(db, meta, [changed.data]);
      return written === undefined ? err(NOT_FOUND) : ok(written);
    }),
  );
}

function renameFolder(
  ctx: UserStoreContext,
  id: string,
  name: string,
): Promise<Result<Folder, FolderError>> {
  const parsed = parseFolderName(name);
  if (!parsed.success) {
    return Promise.resolve(err(invalidName(parsed.error)));
  }
  return updateFolder(ctx, 'folders.rename', id, (folder, siblings) => {
    const clash = sameName(siblings, parsed.data.key, folder.id);
    return clash === undefined
      ? ok({ ...folder, name: parsed.data.name })
      : err(duplicateName(clash));
  });
}

/**
 * Code review L3: the folder note (#13) is saved as typed, like a repository's note, so the editor
 * and the store agree and a later rename writes back the same text; a blank one is no note, and
 * the length is checked on the text as typed.
 */
function noteDescription(input: string | null): Result<string | null, FolderError> {
  const typed = input ?? '';
  if (typed.length > FOLDER_DESCRIPTION_MAX) {
    return err(DESCRIPTION_TOO_LONG);
  }
  return ok(typed.trim() === '' ? null : typed);
}

function describeFolder(
  ctx: UserStoreContext,
  id: string,
  description: string | null,
): Promise<Result<Folder, FolderError>> {
  const clean = noteDescription(description);
  if (!clean.success) {
    return Promise.resolve(clean);
  }
  return updateFolder(ctx, 'folders.setDescription', id, (folder) =>
    ok({ ...folder, description: clean.data }),
  );
}

const MOVE_ERRORS: Readonly<Record<Exclude<ReturnType<typeof checkMove>, 'ok'>, FolderError>> = {
  'not-found': NOT_FOUND,
  'parent-not-found': PARENT_NOT_FOUND,
  'into-itself': INTO_ITSELF,
  'too-deep': TOO_DEEP,
};

/** The folders a move writes (the moved one first), or why it cannot happen. */
function planFolderMove(
  tree: FolderTree,
  id: string,
  parentId: string | null,
  toIndex: number | undefined,
): Result<readonly Folder[], FolderError> {
  const check = checkMove(tree, id, parentId);
  const node = tree.byId.get(id);
  if (check !== 'ok' || node === undefined) {
    return err(check === 'ok' ? NOT_FOUND : MOVE_ERRORS[check]);
  }
  const moving = node.folder;
  const parentChanges = moving.parentId !== parentId;
  const siblings = childrenOf(tree, parentId).filter((folder) => folder.id !== id);
  const clash = parentChanges ? sameName(siblings, folderNameKey(moving.name)) : undefined;
  if (clash !== undefined) {
    return err(duplicateName(clash));
  }
  const ordered = parentChanges ? [...siblings, moving] : childrenOf(tree, parentId);
  const placements = new Map(
    placeFolder(ordered, id, toIndex, parentChanges).map((placement) => [
      placement.id,
      placement.position,
    ]),
  );
  const moved = { ...moving, parentId, position: placements.get(id) ?? moving.position };
  const renumbered = siblings.flatMap((sibling) => {
    const position = placements.get(sibling.id);
    return position === undefined ? [] : [{ ...sibling, position }];
  });
  return ok(placements.has(id) || parentChanges ? [moved, ...renumbered] : []);
}

function moveFolder(
  ctx: UserStoreContext,
  id: string,
  parentId: string | null,
  toIndex: number | undefined,
): Promise<Result<Folder, FolderError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'folders.move', (meta) =>
    db.transaction('rw', db.folders, async (): Promise<Result<Folder, FolderError>> => {
      const tree = await readTree(db);
      const plan = planFolderMove(tree, id, parentId, toIndex);
      if (!plan.success) {
        return plan;
      }
      const [moved] = await putFolders(db, meta, plan.data);
      const unchanged = tree.byId.get(id)?.folder;
      const result = moved ?? unchanged;
      return result === undefined ? err(NOT_FOUND) : ok(result);
    }),
  );
}

function removeFolder(
  ctx: UserStoreContext,
  id: string,
): Promise<Result<FolderRemoval, FolderError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'folders.remove', (meta) =>
    db.transaction('rw', db.folders, db.folderItems, db.links, async () => {
      const tree = await readTree(db);
      const node = tree.byId.get(id);
      if (node === undefined) {
        return err(NOT_FOUND);
      }
      const written = await putFolders(db, meta, planLift(tree, node));
      const childIds: ReadonlySet<string> = new Set(node.children.map((child) => child.folder.id));
      const removed = folderRecordSchema.parse({
        ...node.folder,
        ...tombstoneMeta(meta, node.folder),
      });
      await db.folders.put(removed);
      const items = await removeFolderMembers(db, meta, id);
      const links = await removeOwnerLinks(db, meta, { folderId: id });
      const lifted = written.filter((folder) => childIds.has(folder.id));
      return ok({ removed, lifted, items, links });
    }),
  );
}

export function createFolderStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): FolderStore {
  const ctx = userStoreContext(db, deps);
  return {
    list: async () => (await db.folders.filter(isLive).toArray()).toSorted(compareFolders),
    findAll: () => db.folders.toArray(),
    findById: async (id) => {
      const folder = await db.folders.get(id);
      return folder !== undefined && isLive(folder) ? folder : null;
    },
    create: (input) => createFolder(ctx, input),
    rename: (id, name) => renameFolder(ctx, id, name),
    setDescription: (id, description) => describeFolder(ctx, id, description),
    move: (id, parentId, toIndex) => moveFolder(ctx, id, parentId, toIndex),
    remove: (id) => removeFolder(ctx, id),
  };
}
