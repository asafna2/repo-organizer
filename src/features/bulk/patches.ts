// Building blocks of undo patches (D21, T6.05): the stamp a write left on a user record, and the
// corpus state of a `repos` row (its sources and whether it is gone), which is all an undo ever
// restores of a row: its GitHub metadata belongs to the sync. The state also carries the sync
// run that last saw the star, the row's stamp for it (review L6): an undo compares it, never
// writes it.
import type { Repo, SyncMeta } from '@/shared/db/types';
import type { RecordPatch, RepoCorpusState, UndoStamp } from '@/shared/db/undo-types';

export function stampOf(record: SyncMeta): UndoStamp {
  return { updatedAt: record.updatedAt, deviceId: record.deviceId };
}

export function corpusStateOf(repo: Repo): RepoCorpusState {
  return {
    sources: { starred: repo.sources.starred, owned: repo.sources.owned },
    starredAt: repo.starredAt,
    status: repo.status,
    goneAt: repo.goneAt,
    starredRunId: repo.seen.starredRunId,
  };
}

export function sameCorpusState(a: RepoCorpusState, b: RepoCorpusState): boolean {
  return (
    a.sources.starred === b.sources.starred &&
    a.sources.owned === b.sources.owned &&
    a.starredAt === b.starredAt &&
    a.status === b.status &&
    a.goneAt === b.goneAt &&
    a.starredRunId === b.starredRunId
  );
}

/** The patch of a row whose corpus state went from `before` to `after`. */
export function repoPatch(before: Repo, after: Repo): RecordPatch {
  return {
    table: 'repos',
    key: before.id,
    before: corpusStateOf(before),
    after: corpusStateOf(after),
  };
}

/** The repository a patch is about; null for a tag, which belongs to none. */
export function repoIdOfPatch(patch: RecordPatch): number | null {
  switch (patch.table) {
    case 'tags':
      return null;
    case 'repoTags':
      return patch.key[0];
    case 'folderItems':
      return patch.key[1];
    default:
      return patch.key;
  }
}

/** The repositories the patches change, each once, ascending. */
export function repoIdsOfPatches(patches: readonly RecordPatch[]): readonly number[] {
  const ids = patches.flatMap((patch) => {
    const id = repoIdOfPatch(patch);
    return id === null ? [] : [id];
  });
  return [...new Set(ids)].toSorted((a, b) => a - b);
}
