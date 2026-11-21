// The pull of a Gist sync (PRD 3.7, T8.06; fix round): `GET /gists/{id}`, then the payload checks
// (gist-payload-read.ts) on the files the meta file names. A 404 is checked against the gist list:
// when the list answers, the gist was deleted; when it does not, the token lacks the Gists
// permission. A public gist is refused. A named file GitHub cut (`truncated`) is a clean failure
// with its own key: the raw URL is never read (decision of the fix round: the release CSP allows
// only the API host), and nothing changes on this device. Nothing is written here.
import {
  GIST_DESCRIPTION,
  findGistByFile,
  getGist,
  type Gist,
} from '@/features/github-api/gist-api';
import type { GitHubClient } from '@/features/github-api/http-client';
import { err, ok, type Result } from '@/shared/result';
import {
  DELETED_FAILURE,
  PUBLIC_FAILURE,
  apiFailure,
  isNotFound,
  payloadFailure,
  type SyncFailure,
} from './gist-errors';
import { META_FILE, payloadError } from './gist-payload';
import { parsePayload, readMeta, type ParsedPayload, type ReadOptions } from './gist-payload-read';

export interface Pulled {
  readonly gist: Gist;
  readonly payload: ParsedPayload;
}

/** Why the gist is missing: deleted (the list answers) or out of the token's reach. */
async function missing(client: GitHubClient): Promise<SyncFailure> {
  const listed = await findGistByFile(client, META_FILE, GIST_DESCRIPTION);
  return listed.success ? DELETED_FAILURE : apiFailure(listed.error);
}

/** The gist, or why it cannot be read. */
export async function fetchGist(
  client: GitHubClient,
  id: string,
): Promise<Result<Gist, SyncFailure>> {
  const answer = await getGist(client, id);
  if (!answer.success) {
    return err(isNotFound(answer.error) ? await missing(client) : apiFailure(answer.error));
  }
  return answer.data.data.isPublic ? err(PUBLIC_FAILURE) : ok(answer.data.data);
}

/** The write id in the gist's meta file when it came whole; else null. */
export function metaWriteId(gist: Gist): string | null {
  const file = gist.files.get(META_FILE);
  if (file === undefined || file.truncated || file.content === null) {
    return null;
  }
  const meta = readMeta(new Map([[META_FILE, file.content]]));
  return meta.success ? meta.data.writeId : null;
}

/** The texts of the meta file and the files it names, or a failure for a cut one. */
export function namedTexts(gist: Gist): Result<ReadonlyMap<string, string>, SyncFailure> {
  const file = gist.files.get(META_FILE);
  if (file === undefined) {
    return err(payloadFailure(payloadError('not-sync-data')));
  }
  if (file.truncated || file.content === null) {
    return err(payloadFailure(payloadError('file-cut')));
  }
  const meta = readMeta(new Map([[META_FILE, file.content]]));
  if (!meta.success) {
    return err(payloadFailure(meta.error));
  }
  let texts: ReadonlyMap<string, string> = new Map([[META_FILE, file.content]]);
  for (const name of Object.values(meta.data.files).flat()) {
    const part = gist.files.get(name);
    if (part !== undefined && (part.truncated || part.content === null)) {
      return err(payloadFailure(payloadError('file-cut')));
    }
    if (part?.content !== undefined && part.content !== null) {
      texts = new Map([...texts, [name, part.content]]);
    }
  }
  return ok(texts);
}

export async function pullGist(
  client: GitHubClient,
  id: string,
  options: ReadOptions = {},
): Promise<Result<Pulled, SyncFailure>> {
  const gist = await fetchGist(client, id);
  if (!gist.success) {
    return gist;
  }
  const texts = namedTexts(gist.data);
  if (!texts.success) {
    return texts;
  }
  const payload = parsePayload(texts.data, options);
  return payload.success
    ? ok({ gist: gist.data, payload: payload.data })
    : err(payloadFailure(payload.error));
}
