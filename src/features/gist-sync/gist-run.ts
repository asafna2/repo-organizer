// One attempt of a Gist sync (PRD 3.7, R7, T8.06; fix round): pull the gist (gist-pull.ts), read
// this device's data in one transaction (local-data.ts), merge them in a pure function with the
// tombstone cleanup (merge.ts), stop before writing when the merge would end many local records
// (mass-delete.ts), find the note texts the merge drops (note-conflicts.ts), write the merge here
// (local-apply.ts) and push it (gist-push.ts). `raced` means another write landed: the caller
// starts again. After a push, the note versions both sides now hold become the bases of the next
// conflict check.
//
// The cleanup runs only when this device is in the gist's devices map (code review M1): a device
// on its first sync may hold live records whose tombstones the cleanup would drop, and they would
// come back. A gist whose meta file names parts it lacks is treated as a race; on the last try it
// is read in partial mode and this device recovers it (code review H5): the readable parts merge
// with local data and a full write replaces it, without the cleanup and without saving bases.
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
import { readLocalSnapshot } from './local-data';
import { findMassDeletion, type MassDeletion } from './mass-delete';
import { mergeSyncData, type MergeResult } from './merge';
import { loadNoteBases, saveNoteBases } from './note-bases';
import { findLostNotes } from './note-conflicts';

export interface GistSyncDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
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
  /** Records of the gist that failed their schema, kept aside. */
  readonly skipped: number;
  readonly clamped: number;
  /** `meta.lastStamp` as the merge read it (code review M3). */
  readonly syncedStamp: string | null;
}

/** How this attempt runs: which try it is, and whether the user let a mass deletion through. */
export interface AttemptPlan {
  readonly last: boolean;
  /** A rolling backup was already taken this run. */
  readonly backedUp: boolean;
  readonly allowMassDelete: boolean;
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

const RACE_CODES: ReadonlySet<string> = new Set(['incomplete', 'malformed']);

/** The pull, retried in partial mode on the last try of a gist that names missing parts. */
async function pullFor(
  deps: GistSyncDeps,
  gistId: string,
  plan: AttemptPlan,
): Promise<Result<Pulled | 'raced', SyncFailure>> {
  const now = deps.clock.now();
  const pulled = await pullGist(deps.client, gistId, { now });
  if (pulled.success || !RACE_CODES.has(pulled.error.code)) {
    return pulled;
  }
  return plan.last ? pullGist(deps.client, gistId, { now, partial: true }) : ok('raced');
}

interface MergedHere {
  readonly merged: MergeResult;
  readonly applied: Applied;
  readonly syncedStamp: string | null;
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
  const recovering = pulled.payload.missing.length > 0;
  const options = known && !recovering ? { collectAt: now } : {};
  const merged = mergeSyncData(snapshot.data, remote, options);
  const found = findMassDeletion(snapshot.raw, merged.data);
  if (found !== null && !context.plan.allowMassDelete) {
    return ok(found);
  }
  const bases = await loadNoteBases(deps.db);
  const lost = findLostNotes({
    local: snapshot.data.notes,
    remote: remote.notes,
    merged: merged.data.notes,
    bases,
  });
  try {
    const input = {
      lost,
      read: snapshot.raw,
      deviceId: context.deviceId,
      backup: !context.plan.backedUp,
    };
    const applied = await applyMerged({ ...deps, newId: newIdOf(deps) }, merged, input);
    return ok({ merged, applied, syncedStamp: snapshot.lastStamp });
  } catch {
    (deps.logger ?? sharedLogger).warn('A Gist merge could not be written and was rolled back.');
    return err(STORAGE_FAILURE);
  }
}

function isMassDeletion(value: MergedHere | MassDeletion): value is MassDeletion {
  return 'collection' in value;
}

/** One pull, merge, write and push; see the file comment. */
export async function attemptSync(
  deps: GistSyncDeps,
  gistId: string,
  context: { readonly deviceId: string; readonly plan: AttemptPlan },
): Promise<Result<AttemptOutcome, SyncFailure>> {
  const pulledAt = nowIso(deps.clock);
  const pulled = await pullFor(deps, gistId, context.plan);
  if (!pulled.success || pulled.data === 'raced') {
    return pulled.success ? ok({ kind: 'raced', backedUp: context.plan.backedUp }) : pulled;
  }
  const here = await mergeHere(deps, pulled.data, context);
  if (!here.success) {
    return here;
  }
  if (isMassDeletion(here.data)) {
    return ok({ kind: 'mass-delete', found: here.data });
  }
  const { merged, applied, syncedStamp } = here.data;
  const backedUp = context.plan.backedUp || applied.written > 0;
  const pushed = await pushMerged(deps.client, {
    pulled: pulled.data,
    final: applied.final,
    header: payloadHeader(deps, context.deviceId),
    pulledAt,
    privacy: await readPrivacyFacts(deps.db),
  });
  if (!pushed.success || pushed.data.status === 'raced') {
    return pushed.success ? ok({ kind: 'raced', backedUp }) : pushed;
  }
  if (pulled.data.payload.missing.length === 0) {
    await saveNoteBases(deps.db, applied.final.notes);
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
    },
  });
}
