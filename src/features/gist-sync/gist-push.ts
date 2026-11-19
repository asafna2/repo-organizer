// The push of a Gist sync (PRD 3.7, R12, T8.06; second fix round). The merged data goes out with
// this device's mark in the devices map (the time of the pull: everything up to it was seen, code
// review L1), passed through the privacy filter (gist-privacy.ts), and with the records this build
// could not read written back as they were. A push is skipped when no entity's content changed and
// the gist has this device's mark from the last 12 hours.
//
// The write is ONE PATCH (re-review N4 to N6, N15): the meta file, every part it names under its
// stable name, and a null for each part the pulled meta named that the new one no longer uses and
// that the gist still has (never a null for a file that is gone). Right before it, the gist is read
// again: a meta file other than the pulled one means another device wrote, and the caller merges
// again. What remains is a lost update of the whole gist when another PATCH lands between that
// check and this one: this device's records are not in the gist then, but they are still here and
// go out with the next run (last write wins per record), and a note text cannot be lost: its
// vector then stands concurrent to the gist's, and the next run keeps both (note-vectors.ts).
import { updateGist, type GistFileWrites } from '@/features/github-api/gist-api';
import type { GitHubClient } from '@/features/github-api/http-client';
import { err, ok, type Result } from '@/shared/result';
import { apiFailure, payloadFailure, type SyncFailure } from './gist-errors';
import { buildPayload, type PayloadFiles, type PayloadHeader } from './gist-payload';
import type { PrivacyFacts } from './gist-privacy';
import { fetchGist, metaWriteId, type Pulled } from './gist-pull';
import type { NoteVectors } from './note-vectors';
import type { SyncData } from './sync-data';

/** The devices map keeps a device's mark at least this fresh. */
export const DEVICE_MARK_MAX_AGE_MS = 12 * 60 * 60_000;

export type PushOutcome =
  | { readonly status: 'pushed' | 'unchanged'; readonly nearLimit: boolean }
  | { readonly status: 'raced' };

export interface PushInput {
  readonly pulled: Pulled;
  readonly final: SyncData;
  /** Each note's version vector (note-vectors.ts). */
  readonly vectors: NoteVectors;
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

/** The one PATCH: the new files, and a null for each replaced part the gist still holds. */
export function pushWrites(
  built: PayloadFiles,
  pulledNames: readonly string[],
  present: ReadonlySet<string>,
): GistFileWrites {
  const replaced = pulledNames.filter((name) => !(name in built.files) && present.has(name));
  return Object.fromEntries([
    ...Object.entries(built.files).map(([name, content]) => [name, { content }] as const),
    ...replaced.map((name) => [name, null] as const),
  ]);
}

/** Sends the merged data; see the file comment. */
export async function pushMerged(
  client: GitHubClient,
  input: PushInput,
): Promise<Result<PushOutcome, SyncFailure>> {
  const { pulled, header } = input;
  const devices = { ...input.final.devices, [header.deviceId]: { lastSyncedAt: input.pulledAt } };
  const data = { ...input.final, devices };
  const built = buildPayload(
    data,
    header,
    input.privacy,
    input.vectors,
    pulled.payload.passthrough,
  );
  if (!built.success) {
    return err(payloadFailure(built.error));
  }
  const { nearLimit } = built.data;
  if (!needsPush(input, built.data)) {
    return ok({ status: 'unchanged', nearLimit });
  }
  const check = await fetchGist(client, pulled.gist.id);
  if (!check.success) {
    return check;
  }
  if (metaWriteId(check.data) !== pulled.payload.meta.writeId) {
    return ok({ status: 'raced' });
  }
  const pulledNames = Object.values(pulled.payload.meta.files).flat();
  const writes = pushWrites(built.data, pulledNames, new Set(check.data.files.keys()));
  const written = await updateGist(client, pulled.gist.id, writes);
  return written.success ? ok({ status: 'pushed', nearLimit }) : err(apiFailure(written.error));
}
