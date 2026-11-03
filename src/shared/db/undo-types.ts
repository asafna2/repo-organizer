// Records of the `undoLog` and `undoItems` tables (Phase 6, PRD 3.3 "UndoEntry", D21). An entry
// is a header (its label) and item rows (review M4) that keep, for every record an action changed,
// the record as it was before (`before`, null when the action created it) and the stamp the action
// left on it (`after`). Undo writes `before` back with a fresh stamp (a tombstone when it was
// null), so last-write-wins in the Gist sync (P8) sees the undo as the newest edit; a record whose
// stamp moved on since was edited later and is left alone. For a `repos` row only the corpus
// state that bulk actions change is kept, with the sync run that last saw the star (its stamp,
// review L6), never GitHub metadata, which a sync may rewrite in between. The log is device
// state: it is never exported or synced.
import type {
  FolderItem,
  FollowUp,
  IsoDateTime,
  RepoSources,
  RepoStatus,
  RepoTag,
  SavedRepo,
  SyncMeta,
  Tag,
} from './types';

/** The stamp a write left on a user record; undo applies only while the record still has it. */
export type UndoStamp = Pick<SyncMeta, 'updatedAt' | 'deviceId'>;

interface UserPatch<Table extends string, Key, Record> {
  readonly table: Table;
  /** The Dexie primary key of the record. */
  readonly key: Key;
  /** The record before the action; null when the action created it. */
  readonly before: Record | null;
  readonly after: UndoStamp;
}

export type UserRecordPatch =
  | UserPatch<'tags', string, Tag>
  | UserPatch<'repoTags', readonly [number, string], RepoTag>
  | UserPatch<'folderItems', readonly [string, number], FolderItem>
  | UserPatch<'followUps', number, FollowUp>
  | UserPatch<'savedRepos', number, SavedRepo>;

export type UndoUserTable = UserRecordPatch['table'];

/** The part of a `repos` row that bulk actions change: its sources and whether it is gone. */
export interface RepoCorpusState {
  readonly sources: RepoSources;
  readonly starredAt: IsoDateTime | null;
  readonly status: RepoStatus;
  readonly goneAt: IsoDateTime | null;
  /**
   * `seen.starredRunId`: the sync run that last saw the repository starred. Bulk actions never
   * change it and a sync changes it only when GitHub lists the star again, so a star given and
   * taken back on github.com since the action shows here although the rest looks the same (L6).
   */
  readonly starredRunId: string | null;
}

/** A `repos` row has no stamp: undo applies while its corpus state is still `after`. */
export interface RepoStatePatch {
  readonly table: 'repos';
  readonly key: number;
  readonly before: RepoCorpusState;
  readonly after: RepoCorpusState;
}

export type RecordPatch = UserRecordPatch | RepoStatePatch;

/** What an entry undoes, for its label in the undo list. */
export type UndoAction =
  | 'addTag'
  | 'removeTag'
  | 'addFolder'
  | 'removeFolder'
  | 'setFollowUp'
  | 'clearFollowUp'
  | 'save'
  | 'unsave'
  | 'unstar'
  | 'autoTag'
  | 'deleteTag'
  | 'mergeTag';

export interface UndoLabel {
  readonly action: UndoAction;
  /** How many repositories the action changed. */
  readonly count: number;
  /** The tag or folder the action used, as it was named then; null when none. */
  readonly name: string | null;
  /** A merge: the tag the source went into. */
  readonly target: string | null;
}

/** A repository that an unstar removed from the user's stars, to star again on undo. */
export interface RestarItem {
  readonly repoId: number;
  readonly fullName: string;
}

/**
 * A row of `undoItems` (key `[entryId+seq]`; indexes `entryId`, `[entryId+repoId]`): one patch of
 * a local action, or one repository of an unstar with its patches and its star to give back.
 */
export interface UndoItem {
  readonly entryId: string;
  /** The position in the entry, from 0. */
  readonly seq: number;
  /** The repository the patches are about; null for a tag, which is not in the repoId index. */
  readonly repoId: number | null;
  readonly patches: readonly RecordPatch[];
  /** Unstar: starred again with `PUT` before the patches apply; null for a local action. */
  readonly restar: RestarItem | null;
}

/**
 * A row of `undoLog` (key `id`; index `createdAt`): the header of an entry. Its records are the
 * `undoItems` of the entry, written back on undo in the order of record-restore.ts. An entry
 * labelled `unstar` stars repositories again on GitHub first (the unstar runner).
 */
export interface UndoEntry {
  readonly id: string;
  readonly createdAt: IsoDateTime;
  readonly label: UndoLabel;
}
