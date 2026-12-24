// The live check of the enable button (T8.06, decision of 2026-11-19; fix round): a real action of
// the user, never run on its own. First a pinned backup of the user data as it is (fix round
// decision 4: rolling backups never push it out); none for a device without user data (D62): an
// empty backup, restored, would end all the sync brought in. The note rows of an earlier gist are
// forgotten only when the gist changes (R3-6). Then it looks for the extension's gists by
// description and meta file and takes the oldest, so two devices that each made one agree on it
// (code review M7; the count of the others is kept for a notice). A public one is refused. When
// one is found, the device syncs with it (a full run: pull, merge, push, read back); when none is
// found, a secret gist is created with this device's data, read back and checked by its write id.
// Any failure, an unexpected one too, leaves the sync off, with the reason kept. `deleteSyncGist`
// deletes every sync gist on GitHub (with its revision history, security review L5) and turns the
// sync off. D62, review F1: `restoreFromGist` is the restore's "Restore everything". It refuses
// while the sync is on, on a device that holds any user-data record (user-records.ts) and on an
// account without a sync gist; otherwise it joins the oldest sync gist exactly as the enable
// button joins one. It never creates a gist. Review round 2 M1: the restore names its gist in the
// restoring marker before it joins (restoring-marker.ts), so a restore whose write to GitHub
// failed after the records came in may run again over them. A restore or an enable that synced
// forgets the marker, and so does a restore that stopped before any record came in.
import {
  GIST_DESCRIPTION,
  createGist,
  deleteGist,
  findSyncGists,
  type Gist,
} from '@/features/github-api/gist-api';
import { readUserData } from '@/features/export-import/user-data-snapshot';
import { err, ok, type Result } from '@/shared/result';
import { backUpUserData } from './gist-backups';
import {
  PUBLIC_FAILURE,
  UNEXPECTED_FAILURE,
  VERIFY_FAILURE,
  apiFailure,
  isNotFound,
  payloadFailure,
  type SyncFailure,
} from './gist-errors';
import { META_FILE, buildPayload } from './gist-payload';
import { readPrivacyFacts } from './gist-privacy';
import { pullGist } from './gist-pull';
import { newIdOf, nowIso, payloadHeader, type GistSyncDeps } from './gist-run';
import { loadGistState, updateGistState } from './gist-state-store';
import {
  disableGistSync,
  recordFailure,
  recordSuccess,
  runGistSync,
  type GistSyncOutcome,
} from './gist-sync';
import { hasLiveUserData } from './live-user-data';
import { hasUserRecords } from './user-records';
import { readLocalSnapshot } from './local-data';
import { claimNoteRows } from './note-rows';
import { decideNotes } from './note-vectors';
import { clearRestoring, markRestoring, readRestoring } from './restoring-marker';

interface Created {
  readonly id: string;
  readonly htmlUrl: string;
}

/** Creates the secret gist with this device's data, reads it back and checks the write. */
async function createWithLocal(deps: GistSyncDeps): Promise<Result<Created, SyncFailure>> {
  const { deviceId } = await deps.meta.forWrite();
  const header = payloadHeader(deps, deviceId);
  const devices = { [deviceId]: { lastSyncedAt: header.writtenAt } };
  const snapshot = await readLocalSnapshot(deps.db, devices);
  // A new gist: no note row counts (they belong to another gist), every note is this device's.
  const decided = decideNotes({
    local: snapshot.data.notes,
    localRaw: snapshot.raw.notes,
    rows: new Map(),
    remote: [],
    remoteRaw: new Map(),
    remoteVectors: new Map(),
    deviceId,
  });
  const privacy = await readPrivacyFacts(deps.db);
  const built = buildPayload(snapshot.data, header, privacy, decided.vectors);
  if (!built.success) {
    return err(payloadFailure(built.error));
  }
  const files = built.data.files;
  const created = await createGist(deps.client, { description: GIST_DESCRIPTION, files });
  if (!created.success) {
    return err(apiFailure(created.error));
  }
  const { id, htmlUrl } = created.data.data;
  const back = await pullGist(deps.client, id);
  if (!back.success) {
    return back;
  }
  if (back.data.payload.meta.writeId !== header.writeId) {
    return err(VERIFY_FAILURE);
  }
  await claimNoteRows(deps.db, id);
  await deps.db.gistNoteBases.bulkPut([...decided.rows]);
  return ok({ id, htmlUrl });
}

async function turnOff(deps: GistSyncDeps): Promise<void> {
  await updateGistState(deps.db, (state) => ({
    ...state,
    enabled: false,
    phase: 'off',
    gistId: null,
    htmlUrl: null,
  }));
}

async function joinFound(
  deps: GistSyncDeps,
  found: Gist,
  others: number,
): Promise<GistSyncOutcome> {
  await updateGistState(deps.db, (state) => ({
    ...state,
    enabled: true,
    phase: 'idle',
    gistId: found.id,
    htmlUrl: found.htmlUrl,
    duplicateGists: others,
  }));
  const outcome = await runGistSync(deps);
  if (outcome.status === 'failed' && !outcome.disabled) {
    // The first sync is part of the check: it must succeed for the sync to stay on.
    await turnOff(deps);
  }
  return outcome;
}

async function startFresh(deps: GistSyncDeps): Promise<GistSyncOutcome> {
  const created = await createWithLocal(deps);
  if (!created.success) {
    return recordFailure(deps, { ...created.error, disable: true });
  }
  await updateGistState(deps.db, (state) => ({
    ...state,
    enabled: true,
    gistId: created.data.id,
    htmlUrl: created.data.htmlUrl,
    duplicateGists: 0,
    lastAttemptAt: nowIso(deps.clock),
  }));
  const summary = { pushed: true, written: 0, conflicts: 0, repairs: 0, attempts: 1 };
  return recordSuccess(deps, {
    ...summary,
    nearLimit: false,
    skipped: 0,
    clamped: 0,
    waitingNotes: [],
    unwritableNotes: [],
    syncedStamp: (await loadGistState(deps.db)).syncedStamp,
  });
}

async function enableChecked(deps: GistSyncDeps): Promise<GistSyncOutcome> {
  const found = await findSyncGists(deps.client, META_FILE, GIST_DESCRIPTION);
  if (!found.success) {
    return recordFailure(deps, apiFailure(found.error));
  }
  const [oldest] = found.data;
  if (oldest?.isPublic === true) {
    return recordFailure(deps, PUBLIC_FAILURE);
  }
  const current = await readUserData(deps.db);
  if (hasLiveUserData(current)) {
    const at = nowIso(deps.clock);
    await backUpUserData({ ...deps, newId: newIdOf(deps) }, current, { at, pinned: true });
  }
  if (oldest !== undefined) {
    // R3-6: the note rows stay when this is the gist they belong to; another gist clears them.
    await claimNoteRows(deps.db, oldest.id);
  }
  return oldest === undefined ? startFresh(deps) : joinFound(deps, oldest, found.data.length - 1);
}

export async function enableGistSync(deps: GistSyncDeps): Promise<GistSyncOutcome> {
  try {
    const outcome = await enableChecked(deps);
    if (outcome.status === 'synced') {
      // The records here are the sync's now: no restore is left to finish.
      await clearRestoring();
    }
    return outcome;
  } catch {
    await turnOff(deps);
    return recordFailure(deps, UNEXPECTED_FAILURE);
  }
}

/**
 * Why the restore did not run. Nothing was written for any; GitHub was asked nothing for the
 * first, nor for the second unless a restore that stopped halfway left its records here.
 */
export type RestoreRefusal = 'sync-on' | 'not-empty' | 'no-gist';

export type RestoreOutcome =
  GistSyncOutcome | { readonly status: 'refused'; readonly reason: RestoreRefusal };

const refused = (reason: RestoreRefusal): RestoreOutcome => ({ status: 'refused', reason });

/** Joins the gist with the restoring marker set; it stays only when records came in. */
async function restoreJoined(
  deps: GistSyncDeps,
  found: Gist,
  others: number,
): Promise<GistSyncOutcome> {
  await markRestoring(found.id);
  await claimNoteRows(deps.db, found.id);
  const outcome = await joinFound(deps, found, others);
  if (outcome.status === 'synced' || !(await hasUserRecords(deps.db))) {
    await clearRestoring();
  }
  return outcome;
}

async function restoreChecked(deps: GistSyncDeps): Promise<RestoreOutcome> {
  if ((await loadGistState(deps.db)).enabled) {
    return refused('sync-on');
  }
  const hasRecords = await hasUserRecords(deps.db);
  const restoring = hasRecords ? await readRestoring() : null;
  if (hasRecords && restoring === null) {
    return refused('not-empty');
  }
  const found = await findSyncGists(deps.client, META_FILE, GIST_DESCRIPTION);
  if (!found.success) {
    return recordFailure(deps, apiFailure(found.error));
  }
  const [oldest] = found.data;
  if (oldest === undefined) {
    return refused('no-gist');
  }
  if (oldest.isPublic) {
    return recordFailure(deps, PUBLIC_FAILURE);
  }
  // M1: records that a restore of this very gist saved here before its write to GitHub failed
  // are no data of this device's own, and the user already chose to turn the backup on: the
  // retry takes them in. Records with no such restore behind them, or another gist's, stay.
  if (hasRecords && restoring !== oldest.id) {
    return refused('not-empty');
  }
  return restoreJoined(deps, oldest, found.data.length - 1);
}

/**
 * Takes the backup gist in on a device without data. No acknowledgement of the "a secret gist is
 * not private" warning is asked: this only adopts a gist that exists, which the user made after
 * that warning, and a device without a single record pushes nothing of its own into it.
 */
export async function restoreFromGist(deps: GistSyncDeps): Promise<RestoreOutcome> {
  try {
    return await restoreChecked(deps);
  } catch {
    await turnOff(deps);
    return recordFailure(deps, UNEXPECTED_FAILURE);
  }
}

/**
 * Deletes every sync gist on GitHub (re-review N12: the one this device uses and any other the
 * account holds), and turns the sync off; local data stays as it is. A gist already gone (404)
 * counts as deleted; any other failure stops with the state unchanged, so a retry is safe.
 */
export async function deleteSyncGist(deps: GistSyncDeps): Promise<Result<void, SyncFailure>> {
  const state = await loadGistState(deps.db);
  const found = await findSyncGists(deps.client, META_FILE, GIST_DESCRIPTION);
  if (!found.success) {
    return err(apiFailure(found.error));
  }
  const ids = [...new Set([...found.data.map((gist) => gist.id), state.gistId ?? ''])].filter(
    (id) => id !== '',
  );
  if (found.data.length === 0 && !state.enabled) {
    return err({ code: 'no-gist', messageKey: 'errors.gist.noGist', disable: false });
  }
  for (const id of ids) {
    const deleted = await deleteGist(deps.client, id);
    if (!deleted.success && !isNotFound(deleted.error)) {
      return err(apiFailure(deleted.error));
    }
  }
  await disableGistSync(deps.db);
  await claimNoteRows(deps.db, null);
  return ok(undefined);
}
