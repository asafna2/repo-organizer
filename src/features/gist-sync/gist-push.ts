// The push of a Gist sync (PRD 3.7, R12, T8.06). The merged data goes out with this device's
// `lastSyncedAt` in the devices map, and without the name of any repository this device knows to
// be private, whatever another device sent. A push is skipped when no entity file changed and the
// gist already has this device's mark from the last 12 hours (the tombstone cleanup needs it, not
// every hourly run). Before it writes, the gist is read again: a gist that moved since the pull
// means another device wrote, and the caller merges again. The write changes only the files that
// differ and deletes payload parts no longer used; then the gist is read back, and the meta file
// must carry this write's id (else another write won, and the caller merges again).
import { updateGist, type GistFileWrites } from '@/features/github-api/gist-api';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { Repo } from '@/shared/db/types';
import { err, ok, type Result } from '@/shared/result';
import { apiFailure, payloadFailure, type SyncFailure } from './gist-errors';
import { buildPayload, META_FILE, type PayloadFiles, type PayloadHeader } from './gist-payload';
import { fetchGist, type Pulled } from './gist-pull';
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
  /** This device's `repos` rows of the repositories the data names. */
  readonly rows: ReadonlyMap<number, Repo>;
}

/** The data without the name of any repository this device knows to be private. */
export function withLocalPrivacy(data: SyncData, rows: ReadonlyMap<number, Repo>): SyncData {
  const hidden = (id: number) => rows.get(id)?.isPrivate === true;
  return {
    ...data,
    repoRefs: data.repoRefs.map((ref) => (hidden(ref.id) ? { ...ref, fullName: null } : ref)),
    savedRepos: data.savedRepos.map((saved) =>
      hidden(saved.repoId) ? { ...saved, fullName: null } : saved,
    ),
  };
}

function needsPush(pulled: Pulled, built: PayloadFiles, deviceId: string, now: number): boolean {
  const entities = (files: ReadonlyMap<string, string>) =>
    [...files].filter(([name]) => name !== META_FILE).toSorted(([a], [b]) => (a < b ? -1 : 1));
  const before = JSON.stringify(entities(pulled.texts));
  const after = JSON.stringify(entities(new Map(Object.entries(built.files))));
  const mark = pulled.payload.meta.devices[deviceId]?.lastSyncedAt;
  return before !== after || mark === undefined || now - Date.parse(mark) > DEVICE_MARK_MAX_AGE_MS;
}

function fileWrites(pulled: Pulled, built: PayloadFiles): GistFileWrites {
  const changed = Object.entries(built.files).filter(
    ([name, text]) => pulled.texts.get(name) !== text,
  );
  const unused = [...pulled.texts.keys()].filter((name) => !(name in built.files));
  return Object.fromEntries([
    ...changed.map(([name, content]) => [name, { content }] as const),
    ...unused.map((name) => [name, null] as const),
  ]);
}

function writeIdOf(text: string | null | undefined): string | null {
  try {
    const value = JSON.parse(text ?? 'null') as { readonly writeId?: unknown } | null;
    return typeof value?.writeId === 'string' ? value.writeId : null;
  } catch {
    return null;
  }
}

/** Sends the merged data; see the file comment. */
export async function pushMerged(
  client: GitHubClient,
  input: PushInput,
): Promise<Result<PushOutcome, SyncFailure>> {
  const { pulled, header } = input;
  const now = Date.parse(header.writtenAt);
  const devices = { ...input.final.devices, [header.deviceId]: { lastSyncedAt: header.writtenAt } };
  const data = { ...withLocalPrivacy(input.final, input.rows), devices };
  const built = buildPayload(data, header);
  if (!built.success) {
    return err(payloadFailure(built.error));
  }
  if (!needsPush(pulled, built.data, header.deviceId, now)) {
    return ok({ status: 'unchanged', nearLimit: built.data.nearLimit });
  }
  const check = await fetchGist(client, pulled.gist.id);
  if (!check.success) {
    return check;
  }
  if (check.data.updatedAt !== pulled.gist.updatedAt) {
    return ok({ status: 'raced' });
  }
  const written = await updateGist(client, pulled.gist.id, fileWrites(pulled, built.data));
  if (!written.success) {
    return err(apiFailure(written.error));
  }
  const back = await fetchGist(client, pulled.gist.id);
  if (!back.success) {
    return back;
  }
  const meta = back.data.files.get(META_FILE);
  const ours = writeIdOf(meta?.truncated === true ? null : meta?.content) === header.writeId;
  return ok(ours ? { status: 'pushed', nearLimit: built.data.nearLimit } : { status: 'raced' });
}
