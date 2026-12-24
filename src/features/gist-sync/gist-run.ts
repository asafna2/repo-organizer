// One attempt of a Gist sync (PRD 3.7, R7, T8.06; fix round): pull the gist (gist-pull.ts), read
// this device's data in one transaction (local-data.ts), merge them in a pure function with the
// tombstone cleanup (merge.ts), stop before writing when the merge would end many local records
// (mass-delete.ts), write the merge here (local-apply.ts) and push it in one PATCH (gist-push.ts).
// The notes are decided first, by their version vectors (note-vectors.ts, third fix round), and the
// merge sees the decided note on both sides. `raced` means another write landed before the PATCH:
// the caller starts again.
//
// The cleanup runs only when this device is in the gist's devices map (code review M1): a device
// on its first sync may hold live records whose tombstones the cleanup would drop, and they would
// come back. A gist whose meta file names parts it lacks is damaged: the run stops with
// `errors.gist.incomplete`, writes nothing and keeps the sync on (second fix round: no recovery
// that writes from one device over the others' data).
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import type { SyncMetaSource } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';
import { STORAGE_FAILURE, type SyncFailure } from './gist-errors';
import type { PayloadHeader } from './gist-payload';
import { readPrivacyFacts } from './gist-privacy';
import { pullGist, type Pulled } from './gist-pull';
import { pushMerged } from './gist-push';
import { applyMerged, type Applied } from './local-apply';
import { readLocalSnapshot, type LocalSnapshot } from './local-data';
import { MassDeletionStop, type MassDeletion } from './mass-delete';

import { mergeSyncData, type MergeResult } from './merge';
import { decideNotes, type NoteVectors } from './note-vectors';

export interface GistSyncDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly meta: SyncMetaSource;
  readonly clock: Clock;
  readonly appVersion: string;
  readonly newId?: () => string;
  readonly logger?: Logger;
  /**
   * When the run loaded its token (epoch ms; review round 2 L4). GitHub's refusal is of that
   * token, so the failure dates from then: a token saved while the run was under way is newer.
   */
  readonly tokenLoadedAt?: number;
}

export interface AttemptSummary {
  /** Whether this run wrote the gist. */
  readonly pushed: boolean;
  /** Records written or deleted on this device. */
  readonly written: number;
  readonly conflicts: number;
  readonly repairs: number;
  readonly nearLimit: boolean;
  /** Records of the gist that failed their schema, kept aside. */
  readonly skipped: number;
  readonly clamped: number;
  /** `meta.lastStamp` as the merge read it (code review M3). */
  readonly syncedStamp: string | null;
  /** Repositories whose note waits for the user to resolve copies (re-review 2 M-2). */
  readonly waitingNotes: readonly number[];
  /** Repositories whose note waits because its vector cannot be written (follow-up review F-4). */
  readonly unwritableNotes: readonly number[];
}

/** How this attempt runs: which try it is, and whether the user let a mass deletion through. */
export interface AttemptPlan {
  readonly last: boolean;
  /** A rolling backup was already taken this run. */
  readonly backedUp: boolean;
  /** The token of the deletion the user confirmed (mass-delete.ts), or null. */
  readonly allowToken: string | null;
}

export type AttemptOutcome =
  | { readonly kind: 'done'; readonly summary: AttemptSummary }
  | { readonly kind: 'raced'; readonly backedUp: boolean }
  | { readonly kind: 'mass-delete'; readonly found: MassDeletion };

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

interface MergedHere {
  readonly merged: MergeResult;
  readonly applied: Applied;
  readonly syncedStamp: string | null;
  readonly vectors: NoteVectors;
  readonly waiting: readonly number[];
  readonly unwritable: readonly number[];
}

/** The notes decided by their vectors (note-vectors.ts), before the merge. */
function decideHere(snapshot: LocalSnapshot, pulled: Pulled, deviceId: string) {
  return decideNotes({
    local: snapshot.data.notes,
    localRaw: snapshot.raw.notes,
    rows: snapshot.rows,
    remote: pulled.payload.data.notes,
    remoteRaw: pulled.payload.rawNoteStamps,
    remoteVectors: pulled.payload.vectors,
    deviceId,
    copies: snapshot.copies,
  });
}

async function mergeHere(
  deps: GistSyncDeps,
  pulled: Pulled,
  context: { readonly deviceId: string; readonly plan: AttemptPlan },
): Promise<Result<MergedHere | MassDeletion, SyncFailure>> {
  const now = deps.clock.now();
  const snapshot = await readLocalSnapshot(deps.db, {}, now);
  const remote = pulled.payload.data;
  const known = context.deviceId in pulled.payload.meta.devices;
  const decided = decideHere(snapshot, pulled, context.deviceId);
  const merged = mergeSyncData(
    { ...snapshot.data, notes: decided.notes },
    { ...remote, notes: decided.notes },
    known ? { collectAt: now } : {},
  );
  const input = {
    lost: decided.lost,
    rows: decided.rows,
    // Both kinds of waiting note stay as they are here (M-2, LOW c).
    waiting: [...decided.waiting, ...decided.unwritable],
    read: snapshot.raw,
    deviceId: context.deviceId,
    backup: !context.plan.backedUp,
    pulledWriteId: pulled.payload.meta.writeId,
    allowToken: context.plan.allowToken,
  };
  let applied: Applied;
  try {
    applied = await applyMerged({ ...deps, newId: newIdOf(deps) }, merged, input);
  } catch (thrown) {
    if (thrown instanceof MassDeletionStop) {
      return ok(thrown.found);
    }
    (deps.logger ?? sharedLogger).warn('A Gist merge could not be written and was rolled back.');
    return err(STORAGE_FAILURE);
  }
  return ok({
    merged,
    applied,
    syncedStamp: snapshot.lastStamp,
    vectors: decided.vectors,
    waiting: decided.waiting,
    unwritable: decided.unwritable,
  });
}

function isMassDeletion(value: MergedHere | MassDeletion): value is MassDeletion {
  return 'token' in value;
}

/** One pull, merge, write and push; see the file comment. */
export async function attemptSync(
  deps: GistSyncDeps,
  gistId: string,
  context: { readonly deviceId: string; readonly plan: AttemptPlan },
): Promise<Result<AttemptOutcome, SyncFailure>> {
  const pulledAt = nowIso(deps.clock);
  const pulled = await pullGist(deps.client, gistId, { now: deps.clock.now() });
  if (!pulled.success) {
    return pulled;
  }
  const here = await mergeHere(deps, pulled.data, context);
  if (!here.success) {
    return here;
  }
  if (isMassDeletion(here.data)) {
    return ok({ kind: 'mass-delete', found: here.data });
  }
  const { merged, applied, syncedStamp, vectors, waiting, unwritable } = here.data;
  const backedUp = context.plan.backedUp || applied.written > 0;
  const pushed = await pushMerged(deps.client, {
    pulled: pulled.data,
    final: applied.final,
    vectors,
    header: payloadHeader(deps, context.deviceId),
    pulledAt,
    privacy: {
      ...(await readPrivacyFacts(deps.db)),
      pulledMarkers: pulled.data.payload.linkMarkers,
    },
  });
  if (!pushed.success || pushed.data.status === 'raced') {
    return pushed.success ? ok({ kind: 'raced', backedUp }) : pushed;
  }
  const { payload } = pulled.data;
  return ok({
    kind: 'done',
    summary: {
      pushed: pushed.data.status === 'pushed',
      written: applied.written,
      conflicts: applied.conflicts,
      repairs: merged.repairs.length,
      nearLimit: pushed.data.nearLimit,
      skipped: Object.values(payload.skipped).reduce((sum, n) => sum + n, 0),
      clamped: payload.clamped,
      syncedStamp,
      waitingNotes: waiting,
      unwritableNotes: unwritable,
    },
  });
}
