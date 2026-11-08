// What an undo needs to decide (review M4): every record its patches are about, the tags and
// folders their memberships need, and every membership of a tag the undo may end (review M3).
// One bulk read a table, inside the caller's transaction, so deciding is done in memory and the
// cost grows with the entry, not with an awaited request per record.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type {
  Folder,
  FolderItem,
  FollowUp,
  Repo,
  RepoTag,
  SavedRepo,
  Tag,
} from '@/shared/db/types';
import type { RecordPatch } from '@/shared/db/undo-types';
import { isLive } from '@/shared/sync-meta/sync-meta';

/** One key for a compound primary key, for the maps below. */
export function pairKey(first: string | number, second: string | number): string {
  return `${String(first)}\u0000${String(second)}`;
}

export interface InverseState {
  readonly tags: ReadonlyMap<string, Tag>;
  /** By `pairKey(repoId, tagId)`. */
  readonly repoTags: ReadonlyMap<string, RepoTag>;
  readonly folders: ReadonlyMap<string, Folder>;
  /** By `pairKey(folderId, repoId)`. */
  readonly folderItems: ReadonlyMap<string, FolderItem>;
  readonly followUps: ReadonlyMap<number, FollowUp>;
  readonly savedRepos: ReadonlyMap<number, SavedRepo>;
  readonly repos: ReadonlyMap<number, Repo>;
  /** Every membership, live or not, of each tag the undo may end. */
  readonly members: ReadonlyMap<string, readonly RepoTag[]>;
}

type PatchOf<T extends RecordPatch['table']> = Extract<RecordPatch, { readonly table: T }>;

function patchesOf<T extends RecordPatch['table']>(
  patches: readonly RecordPatch[],
  table: T,
): readonly PatchOf<T>[] {
  return patches.filter((patch): patch is PatchOf<T> => patch.table === table);
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function found<T>(records: readonly (T | undefined)[]): readonly T[] {
  return records.flatMap((record) => (record === undefined ? [] : [record]));
}

/** Whether undoing the tag patch ends the tag: the action created or revived it. */
export function endsTag(patch: RecordPatch): boolean {
  return patch.table === 'tags' && (patch.before === null || !isLive(patch.before));
}

async function loadTags(db: RepoOrganizerDb, patches: readonly RecordPatch[]) {
  const tagPatches = patchesOf(patches, 'tags');
  const ids = unique([
    ...tagPatches.map((patch) => patch.key),
    ...patchesOf(patches, 'repoTags').map((patch) => patch.key[1]),
  ]);
  const ending = unique(tagPatches.filter(endsTag).map((patch) => patch.key));
  const members =
    ending.length === 0 ? [] : await db.repoTags.where('tagId').anyOf(ending).toArray();
  return {
    tags: new Map(found(await db.tags.bulkGet(ids)).map((tag) => [tag.id, tag])),
    members: Map.groupBy(members, (member) => member.tagId),
  };
}

async function loadMemberships(db: RepoOrganizerDb, patches: readonly RecordPatch[]) {
  const repoTagKeys = patchesOf(patches, 'repoTags').map(({ key }): [number, string] => [...key]);
  const itemKeys = patchesOf(patches, 'folderItems').map(({ key }): [string, number] => [...key]);
  const folderIds = unique(itemKeys.map(([folderId]) => folderId));
  const repoTags = found(await db.repoTags.bulkGet(repoTagKeys));
  const items = found(await db.folderItems.bulkGet(itemKeys));
  const folders = found(await db.folders.bulkGet(folderIds));
  return {
    repoTags: new Map(repoTags.map((record) => [pairKey(record.repoId, record.tagId), record])),
    folderItems: new Map(items.map((record) => [pairKey(record.folderId, record.repoId), record])),
    folders: new Map(folders.map((folder) => [folder.id, folder])),
  };
}

async function loadRepoRecords(db: RepoOrganizerDb, patches: readonly RecordPatch[]) {
  const keys = (table: 'followUps' | 'savedRepos' | 'repos') =>
    unique(patchesOf(patches, table).map((patch) => patch.key));
  const followUps = found(await db.followUps.bulkGet(keys('followUps')));
  const savedRepos = found(await db.savedRepos.bulkGet(keys('savedRepos')));
  const repos = found(await db.repos.bulkGet(keys('repos')));
  return {
    followUps: new Map(followUps.map((record) => [record.repoId, record])),
    savedRepos: new Map(savedRepos.map((record) => [record.repoId, record])),
    repos: new Map(repos.map((record) => [record.id, record])),
  };
}

/** Reads what the patches need; runs inside the caller's transaction (read-only is enough). */
export async function loadInverseState(
  db: RepoOrganizerDb,
  patches: readonly RecordPatch[],
): Promise<InverseState> {
  return {
    ...(await loadTags(db, patches)),
    ...(await loadMemberships(db, patches)),
    ...(await loadRepoRecords(db, patches)),
  };
}
