// One attempt of a Gist sync (PRD 3.7, R7, T8.06): pull the gist (gist-pull.ts), read this
// device's data (local-data.ts), merge them in a pure function with the tombstone cleanup
// (merge.ts), find the note texts the merge drops (note-conflicts.ts), write the merge here with a
// backup first (local-apply.ts), and push it (gist-push.ts). `raced` means the gist moved between
// the pull and the push, or another write won: the caller starts again. After a success the note
// versions both sides now hold become the bases of the next conflict check.
import type { RawReader } from '@/features/github-api/gist-api';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import type { SyncMetaSource } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';
import { STORAGE_FAILURE, type SyncFailure } from './gist-errors';
import type { PayloadHeader } from './gist-payload';
import { pullGist, type Pulled } from './gist-pull';
import { pushMerged } from './gist-push';
import { applyMerged, type Applied } from './local-apply';
import { readLocalSnapshot, readRepoRows } from './local-data';
import { mergeSyncData, type MergeResult } from './merge';
import { loadNoteBases, saveNoteBases } from './note-bases';
import { findLostNotes } from './note-conflicts';
import type { SyncData } from './sync-data';

export interface GistSyncDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly raw: RawReader;
  readonly meta: SyncMetaSource;
  readonly clock: Clock;
  readonly appVersion: string;
  readonly newId?: () => string;
  readonly logger?: Logger;
}

export interface AttemptSummary {
  /** Whether this run wrote the gist. */
  readonly pushed: boolean;
  /** Records written or deleted on this device. */
  readonly written: number;
  readonly conflicts: number;
  readonly repairs: number;
  readonly nearLimit: boolean;
  /** Records of the gist that failed their schema and were skipped. */
  readonly skipped: number;
}

export const nowIso = (clock: Clock): string => new Date(clock.now()).toISOString();

export const newIdOf = (deps: GistSyncDeps): (() => string) =>
  deps.newId ?? (() => crypto.randomUUID());

export function payloadHeader(deps: GistSyncDeps, deviceId: string): PayloadHeader {
  return {
    writeId: newIdOf(deps)(),
    deviceId,
    writtenAt: nowIso(deps.clock),
    appVersion: deps.appVersion,
  };
}

function referencedIds(data: SyncData): readonly number[] {
  const ids = [...data.repoRefs.map((r) => r.id), ...data.savedRepos.map((s) => s.repoId)];
  return [...new Set(ids)];
}

interface MergedHere {
  readonly merged: MergeResult;
  readonly applied: Applied;
}

async function mergeHere(
  deps: GistSyncDeps,
  pulled: Pulled,
): Promise<Result<MergedHere, SyncFailure>> {
  const snapshot = await readLocalSnapshot(deps.db, {});
  const local = snapshot.data;
  const remote = pulled.payload.data;
  const merged = mergeSyncData(local, remote, { collectAt: deps.clock.now() });
  const lost = findLostNotes({
    local: local.notes,
    remote: remote.notes,
    merged: merged.data.notes,
    bases: await loadNoteBases(deps.db),
  });
  try {
    const input = { lost, read: snapshot.raw };
    return ok({
      merged,
      applied: await applyMerged({ ...deps, newId: newIdOf(deps) }, merged, input),
    });
  } catch {
    (deps.logger ?? sharedLogger).warn('A Gist merge could not be written and was rolled back.');
    return err(STORAGE_FAILURE);
  }
}

/** One pull, merge, write and push; see the file comment. */
export async function attemptSync(
  deps: GistSyncDeps,
  gistId: string,
  deviceId: string,
): Promise<Result<AttemptSummary | 'raced', SyncFailure>> {
  const pulled = await pullGist(deps.client, deps.raw, gistId);
  if (!pulled.success) {
    return pulled;
  }
  const here = await mergeHere(deps, pulled.data);
  if (!here.success) {
    return here;
  }
  const { merged, applied } = here.data;
  const rows = await readRepoRows(deps.db, referencedIds(applied.final));
  const header = payloadHeader(deps, deviceId);
  const pushed = await pushMerged(deps.client, deps.raw, {
    pulled: pulled.data,
    final: applied.final,
    header,
    rows,
  });
  if (!pushed.success || pushed.data.status === 'raced') {
    return pushed.success ? ok('raced') : pushed;
  }
  await saveNoteBases(deps.db, applied.final.notes);
  return ok({
    pushed: pushed.data.status === 'pushed',
    written: applied.written,
    conflicts: applied.conflicts,
    repairs: merged.repairs.length,
    nearLimit: pushed.data.nearLimit,
    skipped: Object.values(pulled.data.payload.skipped).reduce((sum, n) => sum + n, 0),
  });
}
