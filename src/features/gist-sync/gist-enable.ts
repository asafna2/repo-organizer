// The live check of the enable button (T8.06, decision of 2026-11-19): a real action of the user,
// never run on its own. It looks for the extension's gist by its description and meta file. A
// public one is refused. When one is found, the device syncs with it (a full run: pull, merge,
// push, read back); when none is found, a secret gist is created with this device's data, read
// back and checked by its write id. Any failure leaves the sync off, with the reason kept.
import { GIST_DESCRIPTION, createGist, findGistByFile } from '@/features/github-api/gist-api';
import { err, ok, type Result } from '@/shared/result';
import {
  PUBLIC_FAILURE,
  VERIFY_FAILURE,
  apiFailure,
  payloadFailure,
  type SyncFailure,
} from './gist-errors';
import { META_FILE, buildPayload } from './gist-payload';
import { pullGist } from './gist-pull';
import { nowIso, payloadHeader, type GistSyncDeps } from './gist-run';
import { updateGistState } from './gist-state-store';
import { recordFailure, recordSuccess, runGistSync, type GistSyncOutcome } from './gist-sync';
import { readLocalSyncData } from './local-data';
import { saveNoteBases } from './note-bases';

interface Created {
  readonly id: string;
  readonly htmlUrl: string;
}

/** Creates the secret gist with this device's data, reads it back and checks the write. */
async function createWithLocal(deps: GistSyncDeps): Promise<Result<Created, SyncFailure>> {
  const { deviceId } = await deps.meta.forWrite();
  const header = payloadHeader(deps, deviceId);
  const devices = { [deviceId]: { lastSyncedAt: header.writtenAt } };
  const local = await readLocalSyncData(deps.db, devices);
  const built = buildPayload(local, header);
  if (!built.success) {
    return err(payloadFailure(built.error));
  }
  const files = built.data.files;
  const created = await createGist(deps.client, { description: GIST_DESCRIPTION, files });
  if (!created.success) {
    return err(apiFailure(created.error));
  }
  const { id, htmlUrl } = created.data.data;
  const back = await pullGist(deps.client, deps.raw, id);
  if (!back.success) {
    return back;
  }
  if (back.data.payload.meta.writeId !== header.writeId) {
    return err(VERIFY_FAILURE);
  }
  await saveNoteBases(deps.db, local.notes);
  return ok({ id, htmlUrl });
}

async function joinFound(deps: GistSyncDeps, found: Created): Promise<GistSyncOutcome> {
  await updateGistState(deps.db, (state) => ({
    ...state,
    enabled: true,
    phase: 'idle',
    gistId: found.id,
    htmlUrl: found.htmlUrl,
  }));
  const outcome = await runGistSync(deps);
  if (outcome.status === 'failed' && !outcome.disabled) {
    // The first sync is part of the check: it must succeed for the sync to stay on.
    await updateGistState(deps.db, (state) => ({
      ...state,
      enabled: false,
      phase: 'off',
      gistId: null,
      htmlUrl: null,
    }));
  }
  return outcome;
}

export async function enableGistSync(deps: GistSyncDeps): Promise<GistSyncOutcome> {
  const found = await findGistByFile(deps.client, META_FILE, GIST_DESCRIPTION);
  if (!found.success) {
    return recordFailure(deps, apiFailure(found.error));
  }
  if (found.data?.isPublic === true) {
    return recordFailure(deps, PUBLIC_FAILURE);
  }
  if (found.data !== null) {
    return joinFound(deps, found.data);
  }
  const created = await createWithLocal(deps);
  if (!created.success) {
    return recordFailure(deps, { ...created.error, disable: true });
  }
  await updateGistState(deps.db, (state) => ({
    ...state,
    enabled: true,
    gistId: created.data.id,
    htmlUrl: created.data.htmlUrl,
    lastAttemptAt: nowIso(deps.clock),
  }));
  const summary = { pushed: true, written: 0, conflicts: 0, repairs: 0, attempts: 1 };
  return recordSuccess(deps, { ...summary, nearLimit: false, skipped: 0 });
}
