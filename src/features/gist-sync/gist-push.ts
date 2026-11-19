// The push of a Gist sync (PRD 3.7, R12, T8.06; fix round, code review H5). The merged data goes
// out with this device's mark in the devices map (the time of the pull: everything up to it was
// seen, code review L1), passed through the privacy filter (gist-privacy.ts), and with the records
// this build could not read written back as they were. A push is skipped when no entity's content
// changed and the gist has this device's mark from the last 12 hours.
//
// The write is atomic for every reader:
// 1. one PATCH writes every part under new names of this write (gist-files.ts), and deletes the
//    parts no meta file names that are older than STALE_PART_AGE_MS (old writes, never one that
//    may still be in flight);
// 2. the gist is read again: when its meta file is no longer the one pulled, another device
//    wrote; this write's parts are deleted and the caller merges again;
// 3. a second PATCH writes the meta file that names the new parts;
// 4. the gist is read back and parsed whole: it must carry this write's id and read cleanly;
//    then one more PATCH deletes the parts the replaced meta file named.
// A gist answer carries the meta file and its parts together, so a reader always finds a meta
// file whose parts are all there; only orphans (parts of a write that lost its race and could not
// clean up) wait for the age rule.
import { updateGist, type Gist, type GistFileWrites } from '@/features/github-api/gist-api';
import type { GitHubClient } from '@/features/github-api/http-client';
import { err, ok, type Result } from '@/shared/result';
import { apiFailure, payloadFailure, type SyncFailure } from './gist-errors';
import { PART_FILE, STALE_PART_AGE_MS, partWrittenAt } from './gist-files';
import { buildPayload, META_FILE, type PayloadFiles, type PayloadHeader } from './gist-payload';
import { withLocalPrivacy, type PrivacyFacts } from './gist-privacy';
import { fetchGist, metaWriteId, pullGist, type Pulled } from './gist-pull';
import type { SyncData } from './sync-data';

/** The devices map keeps a device's mark at least this fresh. */
export const DEVICE_MARK_MAX_AGE_MS = 12 * 60 * 60_000;

export type PushOutcome =
  | { readonly status: 'pushed' | 'unchanged'; readonly nearLimit: boolean }
  | { readonly status: 'raced' };

export interface PushInput {
  readonly pulled: Pulled;
  readonly final: SyncData;
  readonly header: PayloadHeader;
  /** When the pull ran: this device's mark in the devices map. */
  readonly pulledAt: string;
  readonly privacy: PrivacyFacts;
}

function needsPush(input: PushInput, built: PayloadFiles): boolean {
  const before = JSON.stringify(input.pulled.payload.texts);
  const after = JSON.stringify(built.texts);
  const mark = input.pulled.payload.meta.devices[input.header.deviceId]?.lastSyncedAt;
  const age = Date.parse(input.header.writtenAt) - Date.parse(mark ?? '');
  return before !== after || mark === undefined || !(age <= DEVICE_MARK_MAX_AGE_MS);
}

/** Part files of the gist no meta names that are old enough to go. */
function staleParts(gist: Gist, named: ReadonlySet<string>, now: number): readonly string[] {
  return [...gist.files.keys()].filter((name) => {
    const at = partWrittenAt(name);
    return PART_FILE.test(name) && !named.has(name) && at !== null && now - at > STALE_PART_AGE_MS;
  });
}

function deletions(names: readonly string[]): GistFileWrites {
  return Object.fromEntries(names.map((name) => [name, null]));
}

async function patch(
  client: GitHubClient,
  id: string,
  files: GistFileWrites,
): Promise<Result<void, SyncFailure>> {
  if (Object.keys(files).length === 0) {
    return ok(undefined);
  }
  const written = await updateGist(client, id, files);
  return written.success ? ok(undefined) : err(apiFailure(written.error));
}

/** Writes the parts, checks no other meta landed, then writes the meta (steps 1 to 3). */
async function writeAtomically(
  client: GitHubClient,
  input: PushInput,
  built: PayloadFiles,
  stale: readonly string[],
): Promise<Result<boolean, SyncFailure>> {
  const id = input.pulled.gist.id;
  const parts = Object.fromEntries(
    Object.entries(built.parts).map(([n, c]) => [n, { content: c }]),
  );
  const first = await patch(client, id, { ...parts, ...deletions(stale) });
  if (!first.success) {
    return first;
  }
  const check = await fetchGist(client, id);
  if (!check.success) {
    return check;
  }
  if (metaWriteId(check.data) !== input.pulled.payload.meta.writeId) {
    await patch(client, id, deletions(Object.keys(built.parts)));
    return ok(false);
  }
  const second = await patch(client, id, { [META_FILE]: { content: built.meta } });
  return second.success ? ok(true) : second;
}

/** Sends the merged data; see the file comment. */
export async function pushMerged(
  client: GitHubClient,
  input: PushInput,
): Promise<Result<PushOutcome, SyncFailure>> {
  const { pulled, header } = input;
  const devices = { ...input.final.devices, [header.deviceId]: { lastSyncedAt: input.pulledAt } };
  const data = { ...withLocalPrivacy(input.final, input.privacy), devices };
  const built = buildPayload(data, header, pulled.payload.passthrough);
  if (!built.success) {
    return err(payloadFailure(built.error));
  }
  const { nearLimit } = built.data;
  const named: ReadonlySet<string> = new Set(Object.values(pulled.payload.meta.files).flat());
  const stale = staleParts(pulled.gist, named, Date.parse(header.writtenAt));
  if (!needsPush(input, built.data)) {
    const cleaned = await patch(client, pulled.gist.id, deletions(stale));
    return cleaned.success ? ok({ status: 'unchanged', nearLimit }) : cleaned;
  }
  const written = await writeAtomically(client, input, built.data, stale);
  if (!written.success || !written.data) {
    return written.success ? ok({ status: 'raced' }) : written;
  }
  const back = await pullGist(client, pulled.gist.id);
  if (back.success && back.data.payload.meta.writeId === header.writeId) {
    // The read-back shows this write: the parts the pulled meta named are named by nothing now.
    const replaced = [...named].filter((name) => !(name in built.data.parts));
    await patch(client, pulled.gist.id, deletions(replaced));
    return ok({ status: 'pushed', nearLimit });
  }
  if (back.success) {
    // Another meta file won: this write's parts are named by nothing now.
    await patch(client, pulled.gist.id, deletions(Object.keys(built.data.parts)));
  }
  return ok({ status: 'raced' });
}
